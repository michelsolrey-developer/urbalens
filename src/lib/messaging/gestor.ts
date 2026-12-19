import "server-only";
/**
 * Gestor IA (paso 7), parte de servidor. Lee el caso, decide con código (patrones, plantillas, reglas) y solo
 * llama a Claude para texto libre. Lo que va «sola» queda programado unos minutos para poder deshacerlo.
 * Ver gestor-core.ts (lógica pura) y decision-core.ts (reglas de la agencia).
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { askClaude } from "@/lib/ai/claude";
import { registerJob } from "@/lib/jobs/queue";
import { audit } from "@/lib/agency/audit-log";
import { decideFor, recordOutcome } from "@/lib/agency/decision";
import { DOUBTS, type Doubt, type Mode } from "@/lib/agency/decision-core";
import { agentState } from "@/lib/agency/agents";
import { fromModel, GESTOR_SYSTEM, gestorPrompt, plan, UNDO_MINUTES, type Ctx, type Step } from "./gestor-core";

const db = () => createAdminClient();
type Ask = (system: string, prompt: string) => Promise<string>;
const claude: Ask = (system, prompt) => askClaude({ system, prompt, effort: "low", maxTokens: 900 });

export type GestorResult = { result: "nada" | "programado" | "propuesta" | "persona" | "parado" | "sin_mensaje" | "ya_respondido"; messageId?: string; usedAI?: boolean };

/**
 * Un turno del Gestor IA en un caso: responde al último mensaje que llegó y aún no tiene respuesta.
 * `manual`: lo ha pedido una persona desde el panel («Preparar respuesta»); nunca sale solo, queda como propuesta.
 */
export async function runGestor(agencyId: string, threadId: string, o: { manual?: boolean; actor?: string | null; ask?: Ask } = {}): Promise<GestorResult> {
  const { data: t } = await db().from("agency_threads").select("id, subject, status, ai_paused, agency_assets(title, address), agencies(name)").eq("id", threadId).eq("agency_id", agencyId).maybeSingle();
  if (!t || t.status === "cerrada") return { result: "parado" };
  if (t.ai_paused && !o.manual) return { result: "parado" };

  const { data: msgs } = await db().from("agency_messages").select("id, lane_participant_id, direction, status, body, created_at").eq("thread_id", threadId).order("created_at").limit(400);
  const list = msgs ?? [];
  const last = [...list].reverse().find((x) => x.direction === "entrante");
  if (!last?.lane_participant_id) return { result: "sin_mensaje" };
  const lane = list.filter((x) => x.lane_participant_id === last.lane_participant_id);
  const after = lane.filter((x) => x.created_at > last.created_at && x.direction === "saliente");
  if (after.length) return { result: "ya_respondido", messageId: after[after.length - 1].id };

  const [{ data: p }, { data: wo }] = await Promise.all([
    db().from("agency_thread_participants").select("id, display_name, role, channel, revoked_at").eq("id", last.lane_participant_id).maybeSingle(),
    db().from("agency_work_orders").select("status, scheduled_start, agency_suppliers(name)").eq("thread_id", threadId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  if (!p || p.revoked_at) return { result: "parado" };
  const asset = (Array.isArray(t.agency_assets) ? t.agency_assets[0] : t.agency_assets) as { title: string | null; address: string | null } | null;
  const agency = (Array.isArray(t.agencies) ? t.agencies[0] : t.agencies) as { name: string } | null;
  const supplier = wo ? ((Array.isArray(wo.agency_suppliers) ? wo.agency_suppliers[0] : wo.agency_suppliers) as { name: string } | null) : null;
  const ctx: Ctx = {
    agency: agency?.name ?? "La agencia",
    subject: t.subject as string, where: asset?.title || asset?.address || null,
    person: { name: p.display_name as string, role: p.role as string },
    answeredBefore: lane.some((x) => x.direction === "saliente" && x.status !== "aprobacion" && x.status !== "borrador"),
    order: wo ? { status: wo.status as string, supplier: supplier?.name ?? null, scheduled: (wo.scheduled_start as string | null) ?? null } : null,
    history: lane.filter((x) => (x.direction === "entrante" || x.direction === "saliente") && x.id !== last.id && x.status !== "aprobacion" && x.status !== "borrador").map((x) => ({ from: x.direction === "entrante" ? "persona" as const : "gestor" as const, text: x.body as string })),
  };

  // 1) Sin IA: patrones y plantillas. 2) Solo si hace falta, Claude.
  let step: Step & { doubts?: Doubt[] } = plan(last.body as string, ctx);
  let usedAI = false;
  if (step.kind === "ia") { step = fromModel(await (o.ask ?? claude)(GESTOR_SYSTEM, gestorPrompt(last.body as string, ctx)), ctx); usedAI = true; }

  const now = new Date();
  // La nota va en la pestaña de la persona a la que no se ha respondido (las notas nunca las ve nadie de fuera).
  const note = async (text: string, reasons: [string, string][], action: string) => {
    const body = reasons.length ? `${text}\n${reasons.map((r) => `· ${r[0]}`).join("\n")}` : text;
    await db().from("agency_messages").insert({ agency_id: agencyId, thread_id: threadId, lane_participant_id: last.lane_participant_id, direction: "interno", author_kind: "ia", body: body.slice(0, 4000), channel: "panel", status: "enviado", ai_generated: true, sent_at: now.toISOString(), rule_action: action, ai_reasons: reasons });
  };

  if (step.kind === "nada") {
    await note(step.note, [], "responder_plantilla");
    await db().from("agency_threads").update({ needs_reply: false }).eq("id", threadId);
    await audit({ agencyId, actor: "ia", action: "ia.gestor", label: "No hacía falta responder", entity: "conversacion", entityId: threadId, via: "sistema" });
    return { result: "nada", usedAI };
  }

  const d = await decideFor(agencyId, "gestor", step.action, { doubts: step.doubts ?? [], at: now });
  if (!d) return { result: "parado" };
  let mode: Mode = step.kind === "persona" ? "persona" : d.decision.mode;
  const reasons = [...d.decision.reasons];
  const stopped = (await agentState(agencyId)).paused;
  if (mode === "sola" && (o.manual || stopped)) {
    mode = "propuesta";
    reasons.push(o.manual ? ["La has pedido tú: queda para que la revises.", "You asked for it: it's left for you to review."] : ["Los agentes están parados: no sale nada solo.", "Agents are stopped: nothing goes out on its own."]);
  }

  if (mode === "persona" || step.kind !== "plantilla") {
    await note(step.kind === "persona" ? step.note : `El Gestor IA no responde a ${ctx.person.name.split(" ")[0]}: lo decide una persona.`, reasons, step.action);
    await audit({ agencyId, actor: "ia", action: "ia.gestor", label: "Caso pasado a una persona", entity: "conversacion", entityId: threadId, via: "sistema" });
    return { result: "persona", usedAI };
  }

  const sola = mode === "sola";
  const { data: row, error } = await db().from("agency_messages").insert({
    agency_id: agencyId, thread_id: threadId, lane_participant_id: p.id, direction: "saliente", author_kind: "ia",
    author_user_id: o.manual ? o.actor ?? null : null, body: step.reply.slice(0, 4000), channel: p.channel,
    status: sola ? "programado" : "aprobacion", ai_generated: true,
    send_after: sola ? new Date(now.getTime() + UNDO_MINUTES * 60_000).toISOString() : null,
    rule_action: step.action, ai_reasons: reasons,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await db().from("agency_threads").update(sola ? { needs_reply: false, last_message_at: now.toISOString() } : { last_message_at: now.toISOString() }).eq("id", threadId);
  await audit({ agencyId, actor: "ia", action: "ia.gestor", label: sola ? "Respuesta del Gestor IA programada (se puede deshacer)" : "Respuesta del Gestor IA por aprobar", entity: "mensaje", entityId: row.id, via: "sistema" });
  // Lo que sale solo cuenta como «tal cual» si nadie lo deshace; al deshacer se anota «corregida».
  if (sola) await recordOutcome(agencyId, "gestor", step.action, "tal_cual", { ref: row.id });
  return { result: sola ? "programado" : "propuesta", messageId: row.id, usedAI };
}

export const doubtLabel = (d: Doubt) => DOUBTS[d];

registerJob("gestor.turn", async (job) => {
  const p = job.payload as { threadId?: string };
  if (job.agency_id && p.threadId) await runGestor(job.agency_id, p.threadId);
});

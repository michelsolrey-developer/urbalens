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
import { DOUBTS, undoMinutes, type Doubt, type Mode } from "@/lib/agency/decision-core";
import { agentState } from "@/lib/agency/agents";
import { classify, fromModel, GESTOR_SYSTEM, gestorPrompt, hintFrom, plan, type Ctx, type Step } from "./gestor-core";
import { fromHint, longDate, MOVE_LABEL, orderStep, type OrderCtx, type OrderStep } from "./gestor-orders-core";
import { FINAL, type WOStatus } from "./workorder-core";
import { proposeOrderStep } from "./gestor-orders";
import { settle } from "./service";

const db = () => createAdminClient();
type Ask = (system: string, prompt: string) => Promise<string>;
const claude: Ask = (system, prompt) => askClaude({ system, prompt, effort: "low", maxTokens: 900, tier: "rapido", cache: true });

export type GestorResult = { result: "nada" | "aplicado" | "programado" | "propuesta" | "persona" | "parado" | "sin_mensaje" | "ya_respondido"; messageId?: string; usedAI?: boolean; order?: boolean };

/**
 * Un turno del Gestor IA en un caso: responde al último mensaje que llegó y aún no tiene respuesta.
 * `manual`: lo ha pedido una persona desde el panel («Preparar respuesta»); nunca sale solo, queda como propuesta.
 */
export async function runGestor(agencyId: string, threadId: string, o: { manual?: boolean; actor?: string | null; ask?: Ask } = {}): Promise<GestorResult> {
  const { data: t } = await db().from("agency_threads").select("id, subject, status, ai_paused, agency_assets(title, address), agencies(name)").eq("id", threadId).eq("agency_id", agencyId).maybeSingle();
  if (!t || t.status === "cerrada") return { result: "parado" };
  if (t.ai_paused && !o.manual) return { result: "parado" };

  const { data: msgs } = await db().from("agency_messages").select("id, lane_participant_id, direction, status, body, created_at").eq("agency_id", agencyId).eq("thread_id", threadId).order("created_at").limit(400);
  const list = msgs ?? [];
  const last = [...list].reverse().find((x) => x.direction === "entrante");
  if (!last?.lane_participant_id) return { result: "sin_mensaje" };
  const lane = list.filter((x) => x.lane_participant_id === last.lane_participant_id);
  const after = lane.filter((x) => x.created_at > last.created_at && x.direction === "saliente");
  if (after.length) return { result: "ya_respondido", messageId: after[after.length - 1].id };

  const [{ data: p }, { data: wo }] = await Promise.all([
    db().from("agency_thread_participants").select("id, display_name, role, channel, revoked_at, supplier_id").eq("agency_id", agencyId).eq("id", last.lane_participant_id).maybeSingle(),
    db().from("agency_work_orders").select("id, status, needs_quote, quote_amount, slots, scheduled_start, supplier_id, incident_id, agency_suppliers(name)").eq("thread_id", threadId).eq("agency_id", agencyId).order("created_at", { ascending: false }).limit(1).maybeSingle(),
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
    order: wo ? { status: wo.status as string, supplier: supplier?.name ?? null, scheduled: (wo.scheduled_start as string | null) ?? null, needsQuote: !!wo.needs_quote, quote: wo.quote_amount == null ? null : Number(wo.quote_amount), slots: ((wo.slots ?? []) as { start: string }[]).map((x) => longDate(x.start)) } : null,
    today: new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date()),
    history: lane.filter((x) => (x.direction === "entrante" || x.direction === "saliente") && x.id !== last.id && x.status !== "aprobacion" && x.status !== "borrador").map((x) => ({ from: x.direction === "entrante" ? "persona" as const : "gestor" as const, text: x.body as string })),
  };

  const now = new Date();
  const body = last.body as string;
  const stopped = (await agentState(agencyId)).paused;

  // La orden abierta, si la hay, tal como la ve el núcleo. El proveedor solo mueve la suya.
  let oc: (OrderCtx & { id: string }) | null = null;
  if (wo && !FINAL.includes(wo.status as WOStatus) && (p.role !== "proveedor" || p.supplier_id === wo.supplier_id)) {
    const { data: inc } = await db().from("agency_incidents").select("status").eq("agency_id", agencyId).eq("id", wo.incident_id).maybeSingle();
    oc = { id: wo.id as string, status: wo.status as WOStatus, needs_quote: !!wo.needs_quote, quote_amount: wo.quote_amount == null ? null : Number(wo.quote_amount), slots: (wo.slots ?? []) as { start: string; end: string }[], scheduled_start: (wo.scheduled_start as string | null) ?? null, ownerPending: inc?.status === "aprobacion", supplier: supplier?.name ?? null };
  }
  const who = (p.display_name as string).split(" ")[0];

  // La nota va en la pestaña de la persona a la que no se ha respondido (las notas nunca las ve nadie de fuera).
  const note = async (text: string, reasons: [string, string][], action: string) => {
    const body = reasons.length ? `${text}\n${reasons.map((r) => `· ${r[0]}`).join("\n")}` : text;
    await db().from("agency_messages").insert({ agency_id: agencyId, thread_id: threadId, lane_participant_id: last.lane_participant_id, direction: "interno", author_kind: "ia", body: body.slice(0, 4000), channel: "panel", status: "enviado", ai_generated: true, sent_at: now.toISOString(), rule_action: action, ai_reasons: reasons });
  };

  // Un paso de la orden: se deja en la orden (al momento, con margen o como propuesta, según las reglas).
  const moveOrder = async (os: OrderStep, ai: boolean): Promise<GestorResult> => {
    const r = await proposeOrderStep(agencyId, oc!.id, oc!.status, os, { lane: p.id as string, who: p.display_name as string, message: last.id as string, manual: o.manual, stopped });
    if (r.result === "persona") {
      await note(`${who} pide «${MOVE_LABEL[os.move][0].toLowerCase()}»: lo decide una persona.`, r.reasons, os.rule);
      return { result: "persona", usedAI: ai, order: true };
    }
    return { result: r.result, usedAI: ai, order: true };
  };

  // 1) Sin IA: patrones (primero lo que siempre decide una persona), pasos de la orden y plantillas.
  const intent = classify(body, ctx);
  const floor = intent === "legal" || intent === "queja" || intent === "datos_personales";
  if (!floor && oc) {
    const os = orderStep(body, p.role as string, oc, now, who);
    if (os) return moveOrder(os, false);
  }
  let step: Step & { doubts?: Doubt[] } = plan(body, ctx);
  let usedAI = false;
  // 2) Solo si hace falta, Claude: responde, o da una pista de paso que se comprueba contra el texto.
  if (step.kind === "ia") {
    const raw = await (o.ask ?? claude)(GESTOR_SYSTEM, gestorPrompt(body, ctx));
    usedAI = true;
    const os = oc ? fromHint(hintFrom(raw), body, p.role as string, oc, now, who) : null;
    if (os) return moveOrder(os, true);
    step = fromModel(raw, ctx);
  }


  if (step.kind === "nada") {
    await note(step.note, [], "responder_plantilla");
    await db().from("agency_threads").update({ needs_reply: false }).eq("agency_id", agencyId).eq("id", threadId);
    await audit({ agencyId, actor: "ia", action: "ia.gestor", label: "No hacía falta responder", entity: "conversacion", entityId: threadId, via: "sistema" });
    return { result: "nada", usedAI };
  }

  const d = await decideFor(agencyId, "gestor", step.action, { doubts: step.doubts ?? [], at: now });
  if (!d) return { result: "parado" };
  let mode: Mode = step.kind === "persona" ? "persona" : d.decision.mode;
  const reasons = [...d.decision.reasons];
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
  // Margen para deshacer según el riesgo: riesgo bajo sale al momento.
  const minutes = sola ? undoMinutes(d.risk) : 0;
  const { data: row, error } = await db().from("agency_messages").insert({
    agency_id: agencyId, thread_id: threadId, lane_participant_id: p.id, direction: "saliente", author_kind: "ia",
    author_user_id: o.manual ? o.actor ?? null : null, body: step.reply.slice(0, 4000), channel: p.channel,
    status: sola ? "programado" : "aprobacion", ai_generated: true,
    send_after: sola ? new Date(now.getTime() + minutes * 60_000).toISOString() : null,
    rule_action: step.action, ai_reasons: reasons,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await db().from("agency_threads").update(sola ? { needs_reply: false, last_message_at: now.toISOString() } : { last_message_at: now.toISOString() }).eq("agency_id", agencyId).eq("id", threadId);
  await audit({ agencyId, actor: "ia", action: "ia.gestor", label: !sola ? "Respuesta del Gestor IA por aprobar" : minutes ? `Respuesta del Gestor IA programada (se puede deshacer ${minutes} min)` : "Respuesta del Gestor IA enviada", entity: "mensaje", entityId: row.id, via: "sistema" });
  if (sola && !minutes) await settle([threadId]);
  // Lo que sale solo cuenta como «tal cual» si nadie lo deshace; al deshacer se anota «corregida».
  if (sola) await recordOutcome(agencyId, "gestor", step.action, "tal_cual", { ref: row.id });
  return { result: sola ? "programado" : "propuesta", messageId: row.id, usedAI };
}

export const doubtLabel = (d: Doubt) => DOUBTS[d];

registerJob("gestor.turn", async (job) => {
  const p = job.payload as { threadId?: string };
  if (job.agency_id && p.threadId) await runGestor(job.agency_id, p.threadId);
});

import "server-only";
/**
 * Gestor IA · órdenes de trabajo (servidor). Deja en la orden el paso que ha entendido (columna ai_pending) y lo
 * aplica según las reglas de la agencia: al momento (riesgo bajo), tras un margen para deshacer (riesgo medio o
 * alto) o cuando una persona lo confirma (propuesta). Todo pasa por advanceOrder, como desde el panel.
 * Lógica pura y tests en gestor-orders-core.ts.
 */
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Membership } from "@/lib/agency/service";
import { can } from "@/lib/agency/roles-core";
import { audit } from "@/lib/agency/audit-log";
import { decideFor, recordOutcome } from "@/lib/agency/decision";
import { undoMinutes } from "@/lib/agency/decision-core";
import { advanceOrder, askOwnerForQuote, type Who } from "./service";
import { isPending, MOVE_LABEL, plan, replyFor, type OrderStep, type Pending } from "./gestor-orders-core";
import type { WOStatus } from "./workorder-core";

const db = () => createAdminClient();
const UUID = /^[0-9a-f-]{36}$/i;

export type ProposeResult = { result: "aplicado" | "programado" | "propuesta" | "persona"; reasons: [string, string][]; minutes?: number };

/**
 * Deja el paso en la orden. `manual`: lo ha pedido una persona (nunca se aplica solo). `stopped`: los agentes
 * están parados. Devuelve «persona» si las reglas dicen que lo decide una persona: entonces no se guarda nada.
 */
export async function proposeOrderStep(agencyId: string, orderId: string, fromStatus: WOStatus, step: OrderStep, o: { lane: string | null; who: string | null; message: string | null; manual?: boolean; stopped?: boolean }): Promise<ProposeResult> {
  const now = new Date();
  const d = await decideFor(agencyId, "gestor", step.rule, { amount: step.amount ?? null, at: now });
  if (!d) return { result: "persona", reasons: [] };
  const reasons: [string, string][] = [step.reason, ...d.decision.reasons];
  let mode = d.decision.mode;
  if (mode === "persona") return { result: "persona", reasons };
  if (mode === "sola" && (step.confirm || o.manual || o.stopped)) {
    mode = "propuesta";
    reasons.push(step.confirm ?? (o.manual ? ["La has pedido tú: queda para que la revises.", "You asked for it: it's left for you to review."] : ["Los agentes están parados: no se aplica nada solo.", "Agents are stopped: nothing is applied on its own."]));
  } else if (step.confirm) reasons.push(step.confirm);

  const minutes = mode === "sola" ? undoMinutes(d.risk) : null;
  const pending: Pending = {
    id: randomUUID(), move: step.move, rule: step.rule, amount: step.amount ?? null, slot: step.slot ?? null, reasons,
    lane: o.lane, who: o.who, message: o.message, at: now.toISOString(),
    apply_after: minutes == null ? null : new Date(now.getTime() + minutes * 60_000).toISOString(), from_status: fromStatus,
  };
  // Solo si la orden sigue como estaba al leer el mensaje: si alguien la ha movido, el paso ya no vale.
  const { data: saved } = await db().from("agency_work_orders").update({ ai_pending: pending }).eq("id", orderId).eq("agency_id", agencyId).eq("status", fromStatus).select("id, thread_id").maybeSingle();
  if (!saved) return { result: "persona", reasons: [...reasons, ["La orden ha cambiado mientras tanto.", "The order changed in the meantime."]] };
  await db().from("agency_threads").update({ needs_reply: false }).eq("agency_id", agencyId).eq("id", saved.thread_id);
  const label = MOVE_LABEL[step.move][0];
  await audit({ agencyId, actor: "ia", action: "ia.gestor", label: minutes === 0 ? `Gestor IA · ${label}` : minutes ? `Gestor IA · ${label} (se aplica en ${minutes} min, se puede deshacer)` : `Gestor IA propone: ${label}`, entity: "orden", entityId: orderId, via: "sistema" });
  if (minutes === 0) {
    const ok = await applyPending(agencyId, orderId, null, { force: true });
    return { result: ok ? "aplicado" : "persona", reasons };
  }
  return { result: minutes ? "programado" : "propuesta", reasons, minutes: minutes ?? undefined };
}

/**
 * Aplica el paso pendiente de una orden. Con `m` lo confirma esa persona (queda a su nombre); sin `m` lo aplica
 * el Gestor IA. Solo una vez: se reclama borrándolo antes de aplicarlo. Devuelve si se ha aplicado.
 */
export async function applyPending(agencyId: string, orderId: string, m: Membership | null, o: { force?: boolean } = {}): Promise<boolean> {
  const { data: row } = await db().from("agency_work_orders").select("id, thread_id, incident_id, status, ai_pending, agency_suppliers(name)").eq("id", orderId).eq("agency_id", agencyId).maybeSingle();
  const p = row?.ai_pending;
  if (!row || !isPending(p)) return false;
  if (!o.force && (!p.apply_after || Date.parse(p.apply_after) > Date.now())) return false;
  const { data: claimed } = await db().from("agency_work_orders").update({ ai_pending: null }).eq("agency_id", agencyId).eq("id", orderId).eq("ai_pending->>id", p.id).select("id").maybeSingle();
  if (!claimed) return false;

  const who: Who = m ? { kind: "equipo", m } : { kind: "ia", agencyId };
  const note = p.who ? `Según el mensaje de ${p.who}` : null;
  const supplier = ((Array.isArray(row.agency_suppliers) ? row.agency_suppliers[0] : row.agency_suppliers) as { name: string } | null)?.name ?? null;
  try {
    if (p.move === "rechazo_propietario" || p.move === "aprobar_propietario") await ownerDecision(agencyId, row.incident_id as string, p.move === "aprobar_propietario", p.who);
    if (p.move === "pedir_propietario") {
      if (!m) throw new Error("Pedir el visto bueno al propietario lo confirma una persona.");
      await askOwnerForQuote(m, orderId);
    }
    for (const s of plan(p.move)) await advanceOrder(who, orderId, s.action, { amount: p.amount, slot: p.slot ?? undefined, note });
    await reply(agencyId, row.thread_id as string, p, supplier);
    await recordOutcome(agencyId, "gestor", p.rule, "tal_cual", { ref: p.id, actor: m?.userId ?? null });
    return true;
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Error desconocido.";
    await db().from("agency_messages").insert({ agency_id: agencyId, thread_id: row.thread_id, lane_participant_id: p.lane, direction: "interno", author_kind: "ia", body: `El Gestor IA no ha podido «${MOVE_LABEL[p.move][0].toLowerCase()}»: ${msg}`.slice(0, 4000), channel: "panel", status: "enviado", ai_generated: true, sent_at: new Date().toISOString(), rule_action: p.rule });
    await db().from("agency_threads").update({ needs_reply: true }).eq("agency_id", agencyId).eq("id", row.thread_id);
    if (m) throw e;
    return false;
  }
}

/** Respuesta con plantilla a quien escribió, una vez aplicado el paso. Sale al momento: el paso ya está hecho. */
async function reply(agencyId: string, threadId: string, p: Pending, supplier: string | null) {
  if (!p.lane) return;
  const { data: lane } = await db().from("agency_thread_participants").select("id, display_name, channel, revoked_at").eq("agency_id", agencyId).eq("id", p.lane).eq("thread_id", threadId).maybeSingle();
  if (!lane || lane.revoked_at) return;
  const body = replyFor(p.move, lane.display_name as string, { supplier, amount: p.amount, slot: p.slot });
  if (!body) return;
  const now = new Date().toISOString();
  await db().from("agency_messages").insert({
    agency_id: agencyId, thread_id: threadId, lane_participant_id: lane.id, direction: "saliente", author_kind: "ia", body, channel: lane.channel,
    status: lane.channel === "enlace" ? "enviado" : "en_cola", sent_at: lane.channel === "enlace" ? now : null, ai_generated: true, rule_action: p.rule,
  });
  await db().from("agency_threads").update({ last_message_at: now }).eq("agency_id", agencyId).eq("id", threadId);
}

/** El propietario responde por mensaje (no desde su portal): se anota igual que en el portal, con «via: mensaje». */
async function ownerDecision(agencyId: string, incidentId: string, approved: boolean, who: string | null) {
  const { data: inc } = await db().from("agency_incidents").select("id, asset_id, title, status, cost_estimate").eq("id", incidentId).eq("agency_id", agencyId).maybeSingle();
  if (!inc || inc.status !== "aprobacion") throw new Error("El presupuesto ya no espera la respuesta del propietario.");
  const decision = { approved, comment: null, at: new Date().toISOString(), via: "mensaje" };
  await db().from("agency_incidents").update({ status: approved ? "aprobada" : "rechazada", owner_decision: decision, updated_at: decision.at }).eq("agency_id", agencyId).eq("id", incidentId).eq("status", "aprobacion");
  const body = `${approved ? "Aprobado" : "Rechazado"} por el propietario${who ? ` (${who})` : ""} por mensaje: ${inc.title}${inc.cost_estimate != null ? ` (${Number(inc.cost_estimate).toLocaleString("es-ES")} €)` : ""}.`;
  await db().from("agency_activities").insert({ agency_id: agencyId, asset_id: inc.asset_id, kind: "sistema", actor: "sistema", section: "gestion", done_at: decision.at, body });
  await audit({ agencyId, actor: "ia", action: "propietario.presupuesto", label: body.slice(0, 200), entity: "incidencia", entityId: incidentId, via: "sistema" });
}

/** Aplica lo que ya ha pasado su margen para deshacer. Sin `threadIds`, en todas las agencias (reloj de cada minuto). */
export async function settleOrders(threadIds?: string[]) {
  let q = db().from("agency_work_orders").select("id, agency_id, ai_pending").not("ai_pending", "is", null);
  if (threadIds) q = q.in("thread_id", threadIds);
  const { data } = await q.limit(50);
  const now = Date.now();
  for (const r of data ?? []) {
    const p = r.ai_pending;
    if (isPending(p) && p.apply_after && Date.parse(p.apply_after) <= now) await applyPending(r.agency_id as string, r.id as string, null);
  }
}

/** Confirmar, descartar o deshacer el paso que el Gestor IA dejó en una orden. Mismo camino para el panel y el agente. */
export async function reviewOrderStep(m: Membership, orderId: string, decision: "confirmar" | "descartar" | "deshacer") {
  if (!UUID.test(orderId)) throw new Error("Orden no encontrada.");
  const { data: row } = await db().from("agency_work_orders").select("id, ai_pending").eq("id", orderId).eq("agency_id", m.agency.id).maybeSingle();
  if (!row) throw new Error("Orden no encontrada.");
  const p = row.ai_pending;
  if (!isPending(p)) throw new Error("Ya no hay ningún paso pendiente en esta orden: puede que ya se haya aplicado. Recarga la página.");
  const label = MOVE_LABEL[p.move][0];

  if (decision === "confirmar") {
    if ((p.move === "aprobar_propietario" || p.move === "pedir_propietario") && !can(m.role, "aprobar")) throw new Error("Aprobar presupuestos lo hace alguien con permiso para aprobar.");
    await applyPending(m.agency.id, orderId, m, { force: true });
    return `Hecho: ${label.toLowerCase()}.`;
  }
  if (decision === "deshacer") {
    if (!p.apply_after || Date.parse(p.apply_after) <= Date.now()) throw new Error("Ya no se puede deshacer: el paso ya se ha aplicado. Si hace falta, cámbialo a mano en la orden.");
    const next: Pending = { ...p, apply_after: null, reasons: [...p.reasons, ["Lo has deshecho: queda para que decidas tú.", "You undid it: it's left for you to decide."]] };
    const { data: ok } = await db().from("agency_work_orders").update({ ai_pending: next }).eq("agency_id", m.agency.id).eq("id", orderId).eq("ai_pending->>id", p.id).select("id").maybeSingle();
    if (!ok) throw new Error("Ya no se puede deshacer: el paso ya se ha aplicado.");
    await recordOutcome(m.agency.id, "gestor", p.rule, "corregida", { ref: p.id, actor: m.userId });
    return "Deshecho. El paso queda como propuesta: confírmalo o descártalo cuando quieras.";
  }
  const { data: ok } = await db().from("agency_work_orders").update({ ai_pending: null }).eq("agency_id", m.agency.id).eq("id", orderId).eq("ai_pending->>id", p.id).select("id").maybeSingle();
  if (!ok) throw new Error("Ya no hay ningún paso pendiente en esta orden.");
  await recordOutcome(m.agency.id, "gestor", p.rule, "descartada", { ref: p.id, actor: m.userId });
  return "Descartado. La orden sigue como estaba.";
}

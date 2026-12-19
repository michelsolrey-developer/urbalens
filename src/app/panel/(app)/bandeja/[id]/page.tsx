import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PanelShell } from "@/components/panel/PanelShell";
import { CaseView } from "@/components/panel/CaseView";
import { LiveRefresh } from "@/components/panel/LiveRefresh";
import { liveAgency } from "@/lib/agency/live";
import { requireMembership } from "@/lib/agency/service";
import { can } from "@/lib/agency/roles-core";
import { listSuppliers, suggestForIncident, threadView } from "@/lib/messaging/service";
import { caseState, TRADES } from "@/lib/messaging/messaging-core";
import { FINAL, needsOwner, nextStep } from "@/lib/messaging/workorder-core";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";
import { decideFor } from "@/lib/agency/decision";
import { MOVE_LABEL } from "@/lib/messaging/gestor-orders-core";
import { canManage } from "@/lib/agency/service";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Case" : "Caso", robots: { index: false } };
}

export default async function CasePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMembership(`/panel/bandeja/${id}`);
  const t = makeT(await getLang());
  const v = await threadView(m, id);
  if (!v) notFound();

  const names = new Map(v.participants.map((p) => [p.id, p.display_name]));
  const lastReal = [...v.messages].reverse().find((x) => x.direction !== "sistema") ?? null;
  const order = v.orders[0] ?? null;
  const state = v.thread.status === "cerrada"
    ? { bucket: "cerrado", label: t("Cerrado", "Closed"), tone: "" }
    : caseState({
        needsReply: v.thread.needsReply,
        pendingApproval: v.messages.filter((x) => x.status === "aprobacion").length,
        stepPending: v.orders.filter((o) => o.ai_pending && !o.ai_pending.apply_after).length,
        failed: v.messages.filter((x) => x.status === "fallido").length,
        order: order ? { status: order.status } : null,
        last: lastReal ? { direction: lastReal.direction, who: lastReal.author_participant_id ? names.get(lastReal.author_participant_id) ?? null : null } : null,
      });

  // Encargar solo tiene sentido con una incidencia y sin otro trabajo abierto.
  const openOrder = v.orders.find((o) => !FINAL.includes(o.status)) ?? null;
  const canOrder = !!v.incident && !openOrder && v.incident.status !== "resuelta" && v.thread.status !== "cerrada";
  const [sug, active] = canOrder && v.incident ? await Promise.all([suggestForIncident(m.agency.id, v.incident.id), listSuppliers(m.agency.id, { activeOnly: true })]) : [null, []];
  // Primero los que mejor encajan (oficio y zona), después el resto de activos.
  const top = new Set(sug?.suggestions.map((s) => s.id));
  const pick = sug ? [
    ...sug.suggestions.map((s) => ({ id: s.id, name: s.name, company: active.find((a) => a.id === s.id)?.company ?? null, fit: true, why: [s.zoneHit ? t("Trabaja en la zona", "Works in the area") : null, s.rating ? `★ ${s.rating}` : null, s.jobs_done ? t(`${s.jobs_done} trabajos`, `${s.jobs_done} jobs`) : null].filter(Boolean).join(" · ") || null })),
    ...active.filter((s) => !top.has(s.id)).map((s) => ({ id: s.id, name: s.name, company: s.company, fit: false, why: s.trades.map((x) => TRADES[x as keyof typeof TRADES] ?? x).join(", ") || null })),
  ] : [];

  // La regla que aplica ahora mismo (sin IA): presupuesto por aprobar, respuesta pendiente o encargo por hacer.
  const pending = v.messages.some((x) => x.status === "aprobacion");
  const ruleAction = openOrder?.status === "presupuestada" && openOrder.quote_amount != null ? "presupuesto" : pending || v.thread.needsReply ? "responder_libre" : canOrder ? "encargar" : null;
  const applied = ruleAction && v.thread.status !== "cerrada" ? await decideFor(m.agency.id, "gestor", ruleAction, { amount: ruleAction === "presupuesto" ? openOrder?.quote_amount ?? null : null }) : null;

  return (
    <PanelShell m={m} current="/panel/bandeja/caso">
      <LiveRefresh agencyId={liveAgency(m.agency.id)} kinds={["caso"]} id={v.thread.id} />
      <CaseView
        thread={{ ...v.thread, createdLabel: null }}
        state={state}
        participants={v.participants.map((p) => ({ id: p.id, name: p.display_name, role: p.role, channel: p.channel, revoked: !!p.revoked_at, lastSeen: p.last_seen_at, hasPhone: !!p.phone, hasEmail: !!p.email }))}
        messages={v.messages.map((x) => ({ id: x.id, lane: x.lane_participant_id, direction: x.direction, author: x.author_kind, authorParticipant: x.author_participant_id, body: x.body, status: x.status, error: x.error, ai: x.ai_generated, at: x.created_at, channel: x.channel, sendAfter: x.send_after ?? null, reasons: x.ai_reasons ?? null }))}
        order={order ? {
          id: order.id, status: order.status, supplier: order.supplier?.name ?? null, description: order.description, quote: order.quote_amount, needsQuote: order.needs_quote,
          scheduled: order.scheduled_start, next: nextStep(order).text,
          pending: order.ai_pending ? { label: MOVE_LABEL[order.ai_pending.move], reasons: order.ai_pending.reasons, applyAfter: order.ai_pending.apply_after, needsApprove: order.ai_pending.move === "aprobar_propietario" || order.ai_pending.move === "pedir_propietario" } : null, ownerNeeded: order.status === "presupuestada" && needsOwner(order.quote_amount, v.threshold) && !(v.incident?.owner_decision?.approved),
        } : null}
        incident={v.incident ? { id: v.incident.id, title: v.incident.title, description: v.incident.description, urgency: v.incident.urgency } : null}
        threshold={v.threshold}
        suggest={sug ? { trade: TRADES[sug.trade] ?? sug.trade, suppliers: pick } : null}
        canOrder={canOrder}
        canWrite={can(m.role, "escribir")}
        canApprove={can(m.role, "aprobar")}
        rule={applied ? { label: applied.spec.label, mode: applied.decision.mode, who: applied.decision.who, reasons: applied.decision.reasons, canEdit: canManage(m) } : null}
      />
    </PanelShell>
  );
}

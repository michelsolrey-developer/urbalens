"use client";
import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useLang, useT } from "@/i18n/client";
import { locale } from "@/i18n/core";
import type { ActionState } from "@/app/panel/actions";
import { arrearsApproveAction, arrearsCancelPlanAction, arrearsDemandAction, arrearsPauseAction, arrearsPlanAction, arrearsPromiseAction } from "@/app/panel/rentals-actions";
import { DEMAND_SOURCES, STEP_TEXT, splitPlan, type ArrearsRow, type Debt, type Installment } from "@/lib/agency/arrears-core";
import { monthName } from "@/lib/agency/rentals-core";
import { Modal } from "./Modal";
import { MoreMenu } from "./MoreMenu";
import { CopyField } from "./CopyField";
import { Msg, Submit } from "./Forms";

export type ArrearsEvent = { id: string; kind: string; step: number | null; channel: string | null; amount: number | null; due_date: string | null; note: string | null; actor: string; created_at: string };
export type ArrearsProps = {
  contractId: string; tenant: string | null; payDay: number; today: string;
  debt: Debt; arrears: (ArrearsRow & { opened_at: string }) | null; next: { step: number; date: string } | null;
  plan: { status: string; total: number; installments: Installment[]; link: string; expires_at: string } | null;
  events: ArrearsEvent[]; canWrite: boolean; canApprove: boolean; hasGuarantor: boolean;
};

const CHANNEL: Record<string, string> = { correo: "por correo", tarea: "tarea para llamar", manual: "a mano", portal: "desde su enlace", sistema: "" };
type ModalKind = null | "plan" | "promesa" | "pausa" | "requerimiento";

/** Primer día de pago a partir de mañana (día de pago del contrato, como mucho el 28). */
function nextPayDate(today: string, payDay: number) {
  const d = Math.min(Math.max(1, payDay || 5), 28);
  const [y, m, day] = today.split("-").map(Number);
  const pick = day < d ? new Date(Date.UTC(y, m - 1, d)) : new Date(Date.UTC(y, m, d));
  return pick.toISOString().slice(0, 10);
}

export function ArrearsCard(p: ArrearsProps) {
  const t = useT();
  const loc = locale(useLang());
  const [modal, setModal] = useState<ModalKind>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const eur = (n: number) => `${n.toLocaleString(loc, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  const day = (x: string) => new Date(x.length === 10 ? `${x}T12:00:00Z` : x).toLocaleDateString(loc, { day: "numeric", month: "short" });
  const a = p.arrears;
  if (!a && !p.debt.total) return null;
  const first = p.tenant?.split(/\s+/)[0] ?? t("El inquilino", "The tenant");

  // Escalera: lo hecho (del historial) y el paso siguiente.
  const asc = [...p.events].reverse();
  const doneAt = (n: number) => asc.find((e) => e.step === n && (e.kind === "recordatorio" || e.kind === "aviso_propietario"));
  const steps = [1, 2, 3, 4].map((n) => ({ n, done: doneAt(n), next: p.next?.step === n ? p.next : null }));
  const lastPromise = asc.filter((e) => e.kind === "promesa").at(-1);
  const lastReply = asc.filter((e) => e.kind === "respuesta").at(-1);
  const reminded = new Set(asc.filter((e) => e.kind === "recordatorio_cuota" && e.due_date).map((e) => e.due_date!));
  const broken = lastPromise && asc.some((e) => e.kind === "promesa_incumplida" && e.created_at >= lastPromise.created_at);
  const months = p.debt.months.map((x) => t(`${eur(x.owed)} de ${monthName(x.period).split(" ")[0].toLowerCase()}`, `${eur(x.owed)} for ${monthName(x.period)}`));
  const stepNow = a?.pending_step ?? (a && a.step < 4 ? a.step + 1 : a?.step ?? 1);
  const planActive = p.plan && (p.plan.status === "propuesto" || p.plan.status === "aceptado");
  const done = (msg?: string) => { setModal(null); setFlash(msg ?? null); };

  return (
    <div className="imp" role="region" aria-label={t("Impago", "Unpaid rent")}>
      <div className="imp-h">
        <b>{t("Impago", "Unpaid rent")}</b>
        <span className="amt">{eur(p.debt.total)}</span>
        {a?.status === "plan" ? <span className="chip ok">{t("Plan de pagos aceptado", "Payment plan accepted")}</span>
          : a?.status === "pausado" ? <span className="chip">{t(`Pausado hasta el ${a.paused_until ? day(a.paused_until) : "—"}`, `Paused until ${a.paused_until ? day(a.paused_until) : "—"}`)}</span>
          : a ? <span className="chip warn">{t(`Paso ${Math.min(stepNow, 4)} de 4`, `Step ${Math.min(stepNow, 4)} of 4`)}</span> : null}
      </div>
      <p className="imp-sub">{months.length ? `${new Intl.ListFormat(loc, { type: "conjunction" }).format(months)}. ` : ""}{t(`El día de pago es el ${Math.min(p.payDay || 5, 28)}.`, `Rent is due on day ${Math.min(p.payDay || 5, 28)}.`)}</p>

      {!a && <p className="imp-note">{t("Los recordatorios empiezan solos mañana a las 9:30. Si ya has hablado con el inquilino, puedes esperar a ese momento para registrar la promesa.", "Reminders start automatically tomorrow at 9:30.")}</p>}

      {a?.promise_date && !broken && (
        <div className="imp-promise"><span className="chip">{t("Promesa de pago", "Payment promise")}</span>{t(`${first} dijo que pagaría${a.promise_amount ? ` ${eur(a.promise_amount)}` : ""} el ${day(a.promise_date)}. ${lastPromise?.actor === "ia" ? " Lo leímos en su correo." : ""} Los recordatorios esperan hasta ese día.`, `${first} said they'd pay${a.promise_amount ? ` ${eur(a.promise_amount)}` : ""} on ${day(a.promise_date)}.${lastPromise?.actor === "ia" ? " Read from their email." : ""}`)}</div>
      )}
      {broken && lastPromise?.due_date && (
        <div className="imp-promise"><span className="chip no">{t("Promesa incumplida", "Broken promise")}</span>{t(`${first} dijo que pagaría el ${day(lastPromise.due_date)}${lastPromise.amount ? ` (${eur(lastPromise.amount)})` : ""}.`, `${first} promised to pay on ${day(lastPromise.due_date)}.`)}</div>
      )}

      {p.plan?.status === "propuesto" && (
        <div className="imp-plan">
          <p className="t-14" style={{ margin: 0 }}>{t(`Plan de ${p.plan.installments.length} cuotas enviado. Esperando a que ${first} lo acepte (el enlace vale hasta el ${day(p.plan.expires_at)}).`, `Plan of ${p.plan.installments.length} instalments sent; waiting for acceptance.`)}</p>
          <CopyField value={p.plan.link} />
        </div>
      )}
      {p.plan?.status === "aceptado" && (
        <ul className="imp-q" aria-label={t("Cuotas del plan", "Plan instalments")}>{p.plan.installments.map((q) => <li key={q.date}><span>{day(q.date)}</span><b>{eur(q.amount)}</b>{reminded.has(q.date) && <small>{t("Recordada", "Reminded")}</small>}</li>)}</ul>
      )}
      {lastReply?.note && (
        <blockquote className="imp-reply"><span>{t(`${first} contestó el ${day(lastReply.created_at)}`, `${first} replied on ${day(lastReply.created_at)}`)}</span>«{lastReply.note.length > 280 ? `${lastReply.note.slice(0, 280)}…` : lastReply.note}»</blockquote>
      )}

      {a && a.status !== "plan" && (
        <ol className="imp-steps">
          {steps.map(({ n, done: d, next }) => (
            <li key={n} className={d ? "done" : next ? "next" : "todo"}>
              <span className="imp-dot" aria-hidden="true" />
              <time>{d ? day(d.created_at) : next ? day(next.date) : "—"}</time>
              <span>
                {STEP_TEXT[n]}{n === 4 && !p.hasGuarantor ? t(" (no hay avalista: solo al propietario)", " (no guarantor: owner only)") : ""}
                {d && CHANNEL[d.channel ?? ""] ? <small>{t(`Enviado ${CHANNEL[d.channel ?? ""]}`, `Sent ${d.channel}`)}</small> : null}
                {!d && a.pending_step === n && <small className="need">{t("Espera tu aprobación", "Waiting for your approval")}</small>}
                {!d && next && a.pending_step !== n && n === 4 && <small className="need">{t("Necesitará tu aprobación ese día", "Will need your approval that day")}</small>}
                {!d && a.pending_step === n && p.canApprove && <ApproveStep contractId={p.contractId} onDone={done} />}
              </span>
            </li>
          ))}
        </ol>
      )}

      {a && p.canWrite && (
        <div className="imp-act">
          {!planActive && <button type="button" className="btn acc" onClick={() => setModal("plan")}>{t("Proponer plan de pagos", "Propose a payment plan")}</button>}
          {a.status !== "plan" && <button type="button" className="btn ghost" onClick={() => setModal("promesa")}>{t("Registrar promesa", "Record a promise")}</button>}
          <MoreMenu label={t("Más acciones del impago", "More unpaid-rent actions")}>
            {a.status === "pausado" ? <PauseResume contractId={p.contractId} onDone={done} /> : a.status !== "plan" && <button type="button" role="menuitem" onClick={() => setModal("pausa")}>{t("Pausar recordatorios", "Pause reminders")}</button>}
            <button type="button" role="menuitem" onClick={() => setModal("requerimiento")}>{t("Preparar requerimiento", "Draft a payment demand")}</button>
            {planActive && <CancelPlan contractId={p.contractId} onDone={done} />}
          </MoreMenu>
        </div>
      )}
      {flash && <p className="ok-msg" role="status" style={{ marginTop: 10 }}>{flash}</p>}

      {modal === "plan" && <PlanModal open onClose={done} p={p} eur={eur} day={day} first={first} />}
      {modal === "promesa" && <PromiseModal open onClose={done} contractId={p.contractId} today={p.today} first={first} />}
      {modal === "pausa" && <PauseModal open onClose={done} contractId={p.contractId} today={p.today} />}
      {modal === "requerimiento" && <DemandModal open onClose={done} contractId={p.contractId} />}
    </div>
  );
}

/** Cierra el modal cuando la acción sale bien (salvo que traiga algo que copiar). */
function useCloseOnOk(s: ActionState, onClose: (msg?: string) => void) {
  const seen = useRef<ActionState | null>(null);
  const cb = useRef(onClose);
  useEffect(() => { cb.current = onClose; });
  useEffect(() => { if (s.ok && !s.data && seen.current !== s) { seen.current = s; cb.current(s.message); } }, [s]);
}

function ApproveStep({ contractId, onDone }: { contractId: string; onDone: (m?: string) => void }) {
  const t = useT();
  const [s, action] = useActionState(arrearsApproveAction, {});
  useCloseOnOk(s, onDone);
  return (
    <form action={action} className="imp-approve">
      <input type="hidden" name="contract_id" value={contractId} />
      <Submit pending={t("Enviando…", "Sending…")}>{t("Aprobar y enviar", "Approve and send")}</Submit>
      <Msg s={s} />
    </form>
  );
}

function PauseResume({ contractId, onDone }: { contractId: string; onDone: (m?: string) => void }) {
  const t = useT();
  const [s, action] = useActionState(arrearsPauseAction, {});
  useCloseOnOk(s, onDone);
  return (
    <form action={action} style={{ display: "contents" }}>
      <input type="hidden" name="contract_id" value={contractId} />
      <input type="hidden" name="until" value="" />
      <button type="submit" role="menuitem">{t("Reanudar recordatorios", "Resume reminders")}</button>
    </form>
  );
}

function CancelPlan({ contractId, onDone }: { contractId: string; onDone: (m?: string) => void }) {
  const t = useT();
  const [s, action] = useActionState(arrearsCancelPlanAction, {});
  useCloseOnOk(s, onDone);
  return (
    <form action={action} style={{ display: "contents" }} onSubmit={(e) => { if (!confirm(t("¿Anular el plan de pagos? Vuelven los recordatorios del impago.", "Cancel the payment plan?"))) e.preventDefault(); }}>
      <input type="hidden" name="contract_id" value={contractId} />
      <button type="submit" role="menuitem" className="no">{t("Anular el plan", "Cancel the plan")}</button>
    </form>
  );
}

function PlanModal({ open, onClose, p, eur, day, first }: { open: boolean; onClose: (m?: string) => void; p: ArrearsProps; eur: (n: number) => string; day: (x: string) => string; first: string }) {
  const t = useT();
  const [n, setN] = useState(3);
  const [start, setStart] = useState(() => nextPayDate(p.today, p.payDay));
  const [s, action] = useActionState(arrearsPlanAction, {});
  useCloseOnOk(s, onClose);
  const quotas = useMemo(() => { try { return start >= p.today ? splitPlan(p.debt.total, n, start) : []; } catch { return []; } }, [n, start, p.debt.total, p.today]);
  const sent = s.ok && !!s.data;
  return (
    <Modal open={open} onClose={() => onClose(sent ? s.message : undefined)} title={t("Proponer plan de pagos", "Propose a payment plan")}
      description={t(`${first} debe ${eur(p.debt.total)}. Las cuotas se pagan junto con la renta de cada mes.`, `${first} owes ${eur(p.debt.total)}. Instalments are paid with each month's rent.`)}
      footer={sent ? <button type="button" className="btn acc" onClick={() => onClose(s.message)}>{t("Hecho", "Done")}</button> : <>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="imp-plan-f" className="btn acc" disabled={!quotas.length}>{t("Crear plan y enviar enlace", "Create plan and send link")}</button>
      </>}>
      {sent ? (
        <div className="stack" style={{ gap: 10 }}>
          <p className="ok-msg" role="status" style={{ margin: 0 }}>{s.message}</p>
          {typeof s.data?.text === "string" ? <CopyField value={s.data.text} multiline /> : typeof s.data?.link === "string" ? <CopyField value={s.data.link} /> : null}
        </div>
      ) : (
        <form id="imp-plan-f" action={action} className="stack" style={{ gap: 14 }}>
          <input type="hidden" name="contract_id" value={p.contractId} />
          <div className="form-grid">
            <label className="field">{t("Número de cuotas", "Number of instalments")}
              <select className="input" name="n" value={n} onChange={(e) => setN(Number(e.target.value))}>
                {[2, 3, 4, 5, 6, 8, 10, 12].map((x) => <option key={x} value={x}>{x}</option>)}
              </select>
            </label>
            <label className="field">{t("Primera cuota", "First instalment")}
              <input className="input" type="date" name="first" value={start} min={p.today} onChange={(e) => setStart(e.target.value)} required />
            </label>
          </div>
          {quotas.length ? (
            <ul className="imp-q" aria-label={t("Cuotas", "Instalments")}>{quotas.map((q) => <li key={q.date}><span>{day(q.date)}</span><b>{eur(q.amount)}</b></li>)}</ul>
          ) : <p className="error" role="alert" style={{ margin: 0 }}>{t("La primera cuota tiene que ser hoy o más adelante.", "The first instalment must be today or later.")}</p>}
          <p className="muted t-14" style={{ margin: 0 }}>{t(`${first} lo acepta con un enlace, sin contraseña. Si no paga una cuota, vuelven los recordatorios del impago.`, `${first} accepts it with a link, no password. If an instalment is missed, reminders resume.`)}</p>
          <Msg s={s} />
        </form>
      )}
    </Modal>
  );
}

function PromiseModal({ open, onClose, contractId, today, first }: { open: boolean; onClose: (m?: string) => void; contractId: string; today: string; first: string }) {
  const t = useT();
  const [s, action] = useActionState(arrearsPromiseAction, {});
  useCloseOnOk(s, onClose);
  return (
    <Modal open={open} onClose={() => onClose()} title={t("Registrar promesa de pago", "Record a payment promise")}
      description={t(`Lo que ${first} ha dicho que pagará. Los recordatorios se paran hasta ese día y te queda una tarea para comprobarlo.`, `What ${first} said they'll pay. Reminders pause until that day.`)}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="imp-prom-f" className="btn acc">{t("Guardar promesa", "Save promise")}</button>
      </>}>
      <form id="imp-prom-f" action={action} className="stack" style={{ gap: 12 }}>
        <input type="hidden" name="contract_id" value={contractId} />
        <div className="form-grid">
          <label className="field">{t("Pagará el día", "Will pay on")}<input className="input" type="date" name="date" min={today} required /></label>
          <label className="field">{t("Importe (opcional)", "Amount (optional)")}<input className="input" name="amount" inputMode="decimal" placeholder={t("Todo lo pendiente", "Everything owed")} /></label>
        </div>
        <label className="field">{t("Nota (opcional)", "Note (optional)")}<input className="input" name="note" maxLength={600} placeholder={t("Ej.: lo dijo por teléfono", "E.g.: said it on the phone")} /></label>
        <Msg s={s} />
      </form>
    </Modal>
  );
}

function PauseModal({ open, onClose, contractId, today }: { open: boolean; onClose: (m?: string) => void; contractId: string; today: string }) {
  const t = useT();
  const [s, action] = useActionState(arrearsPauseAction, {});
  useCloseOnOk(s, onClose);
  const max = new Date(Date.parse(`${today}T12:00:00Z`) + 60 * 86_400_000).toISOString().slice(0, 10);
  return (
    <Modal open={open} onClose={() => onClose()} title={t("Pausar recordatorios", "Pause reminders")}
      description={t("Para cuando hay un motivo (una baja, una conversación en marcha). Como mucho 60 días; luego vuelven solos.", "For when there's a reason. Up to 60 days; then they resume.")}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="imp-pause-f" className="btn acc">{t("Pausar", "Pause")}</button>
      </>}>
      <form id="imp-pause-f" action={action} className="stack" style={{ gap: 12 }}>
        <input type="hidden" name="contract_id" value={contractId} />
        <label className="field">{t("Hasta el día", "Until")}<input className="input" type="date" name="until" min={today} max={max} required /></label>
        <Msg s={s} />
      </form>
    </Modal>
  );
}

function DemandModal({ open, onClose, contractId }: { open: boolean; onClose: (m?: string) => void; contractId: string }) {
  const t = useT();
  const [s, action] = useActionState(arrearsDemandAction, {});
  const ready = s.ok && typeof s.data?.text === "string";
  return (
    <Modal open={open} onClose={() => onClose()} size="lg" title={t("Requerimiento de pago", "Payment demand")}
      description={t("Un borrador con la deuda por meses y las normas que se citan, con su enlace. Urbalens no lo envía: lo revisas (o lo revisa un abogado) y se manda por burofax. Es información con fuente, no asesoramiento jurídico.", "A draft with the debt by month and the cited rules. Urbalens doesn't send it. Sourced information, not legal advice.")}
      footer={ready ? <button type="button" className="btn acc" onClick={() => onClose()}>{t("Hecho", "Done")}</button> : <>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="imp-dem-f" className="btn acc">{t("Preparar borrador", "Prepare draft")}</button>
      </>}>
      {ready ? (
        <div className="stack" style={{ gap: 12 }}>
          <CopyField value={s.data!.text as string} multiline />
          <ul className="rt-law">{DEMAND_SOURCES.map((x) => <li key={x.source}>{x.text} <a href={x.url} target="_blank" rel="noreferrer">{x.source}</a></li>)}</ul>
        </div>
      ) : (
        <form id="imp-dem-f" action={action} className="stack" style={{ gap: 10 }}>
          <input type="hidden" name="contract_id" value={contractId} />
          <p className="t-14" style={{ margin: 0 }}>{t("Incluye los datos del contrato, la deuda de cada mes, el plazo para pagar y las referencias: LAU art. 27.2.a y LEC art. 22.4. Queda anotado en el historial del impago.", "Includes the contract details, the debt for each month, the deadline and the references.")}</p>
          <Msg s={s} />
        </form>
      )}
    </Modal>
  );
}

"use client";

import Link from "next/link";
import { useActionState, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLang, useT } from "@/i18n/client";
import { Modal } from "@/components/panel/Modal";
import { MoreMenu } from "@/components/panel/MoreMenu";
import {
  addCasePersonAction, caseOrderAction, casePersonAccessAction, caseStatusAction, createCaseOrderAction,
  caseControlAction, orderStepAction, prepareReplyAction, reviewMessageAction, sendCaseMessageAction, undoMessageAction,
} from "@/app/panel/case-actions";
import type { ActionState } from "@/app/panel/actions";
import { MODE_HINT, MODE_LABEL, type Mode } from "@/lib/agency/decision-core";
import { when } from "@/components/panel/CaseBoard";

type Person = { id: string; name: string; role: string; channel: string; revoked: boolean; lastSeen: string | null; hasPhone: boolean; hasEmail: boolean };
type Msg = { id: string; lane: string | null; direction: string; author: string; authorParticipant: string | null; body: string; status: string; error: string | null; ai: boolean; at: string; channel: string; sendAfter: string | null; reasons: [string, string][] | null };
/** El paso que el Gestor IA dejó en la orden: con `applyAfter`, se aplica solo a esa hora; sin él, espera confirmación. */
export type OrderPending = { label: [string, string]; reasons: [string, string][]; applyAfter: string | null; needsApprove: boolean };
type Order = { id: string; status: string; supplier: string | null; description: string; quote: number | null; needsQuote: boolean; scheduled: string | null; next: string; ownerNeeded: boolean; pending: OrderPending | null };
type Pick = { id: string; name: string; company: string | null; fit: boolean; why: string | null };

const ROLE: Record<string, [string, string]> = {
  inquilino: ["inquilino", "tenant"], propietario: ["propietario", "owner"], residente: ["residente", "resident"], proveedor: ["proveedor", "supplier"], otro: ["contacto", "contact"],
};
const VIA: Record<string, [string, string]> = { whatsapp: ["WhatsApp", "WhatsApp"], email: ["correo", "email"], enlace: ["enlace seguro", "secure link"], panel: ["panel", "panel"] };
const STATUS: Record<string, [string, string]> = {
  en_cola: ["en camino", "on its way"], enviado: ["enviado", "sent"], entregado: ["entregado", "delivered"], leido: ["leído", "read"], recibido: ["", ""], fallido: ["no entregado", "not delivered"],
};
const first = (s: string) => s.trim().split(/\s+/)[0];
const eur = (n: number) => `${n.toLocaleString("es-ES")} €`;

/** Pasos del trabajo, del aviso al cierre: lo que se ha hecho y, para el paso actual, lo que falta hacer. */
const STEPS: [string, string, string[], string, string][] = [
  ["Aviso recibido", "Report received", [], "Revisar el aviso", "Review the report"],
  ["Proveedor asignado", "Supplier assigned", ["enviada", "aceptada", "presupuestada", "aprobada", "programada", "hecha", "verificada"], "Asignar proveedor", "Assign a supplier"],
  ["Presupuesto aprobado", "Quote approved", ["aprobada", "programada", "hecha", "verificada"], "Aprobar presupuesto", "Approve the quote"],
  ["Cita fijada", "Visit booked", ["programada", "hecha", "verificada"], "Fijar la cita", "Book the visit"],
  ["Trabajo hecho", "Work done", ["hecha", "verificada"], "Hacer el trabajo", "Do the work"],
  ["Comprobado y cerrado", "Checked and closed", ["verificada"], "Comprobar y cerrar", "Check and close"],
];

/** Los pasos que aplican a esta orden, con cuáles están hechos y cuál toca ahora. */
function stepsFor(order: Order) {
  const list = STEPS.filter(([, , on]) => order.needsQuote || on[0] !== "aprobada");
  return list.map(([es, enL, on, nowEs, nowEn], i) => {
    const done = i === 0 || on.includes(order.status);
    const current = !done && (list[i - 1][2].includes(order.status) || i === 1);
    return { es, en: enL, nowEs, nowEn, done, current };
  });
}

function useDone(state: ActionState, cb: (s: ActionState) => void) {
  const last = useRef<ActionState | null>(null);
  useEffect(() => { if (state !== last.current && (state.ok || state.error)) { last.current = state; if (state.ok) cb(state); } }, [state, cb]);
}

/** En pantallas estrechas la columna lateral se recoge en hojas: mismo corte que `.cv-grid` en globals.css. */
const NARROW = "(max-width: 1100px)";

export type AppliedRule = { label: [string, string]; mode: Mode; who: "gestor" | "propietario"; reasons: [string, string][]; canEdit: boolean };

export function CaseView({ thread, state, participants, messages, order, incident, threshold, suggest, canOrder, canWrite, canApprove, rule }: {
  thread: { id: string; ref: string; subject: string; status: string; needsReply: boolean; where: string | null; createdLabel: string | null; aiPaused: boolean };
  state: { bucket: string; label: string; tone: string };
  participants: Person[];
  messages: Msg[];
  order: Order | null;
  incident: { id: string; title: string; description: string | null; urgency: string } | null;
  threshold: number;
  suggest: { trade: string; suppliers: Pick[] } | null;
  canOrder: boolean; canWrite: boolean; canApprove: boolean;
  rule?: AppliedRule | null;
}) {
  const t = useT();
  const en = useLang() === "en";
  const L = (p: [string, string]) => (en ? p[1] : p[0]);
  const people = participants.filter((p) => !p.revoked);
  const byId = useMemo(() => new Map(participants.map((p) => [p.id, p])), [participants]);
  const closed = thread.status === "cerrada";

  // Se abre en la pestaña de quien espera respuesta; si no, la vista completa.
  const waiting = thread.needsReply ? [...messages].reverse().find((m) => m.direction === "entrante")?.lane ?? null : null;
  const [tab, setTab] = useState<string>(waiting && byId.has(waiting) ? waiting : "todo");
  const [notice, setNotice] = useState<string | null>(null);
  const [modal, setModal] = useState<null | "encargar" | "persona" | "trabajo" | "gente">(null);
  const [link, setLink] = useState<string | null>(null);
  const tabsId = useId();

  const lane = tab === "todo" ? null : byId.get(tab) ?? null;
  const shown = lane ? messages.filter((m) => m.lane === lane.id) : messages;
  const tabCount = (id: string) => messages.filter((m) => m.lane === id && (m.status === "aprobacion" || m.status === "fallido")).length + (waiting === id ? 1 : 0);

  const [stState, stAction, stBusy] = useActionState<ActionState, FormData>(caseStatusAction, {});
  useDone(stState, (s) => setNotice(s.message ?? null));

  // Lo que espera a la persona, en orden: un mensaje por aprobar, un paso del trabajo por confirmar o alguien sin respuesta.
  const draft = canApprove && !closed ? messages.find((m) => m.status === "aprobacion") ?? null : null;
  const ownerDraft = draft ? messages.find((m) => m.status === "aprobacion" && m.lane && byId.get(m.lane)?.role === "propietario") ?? null : null;
  const stepWaiting = !closed && canWrite && !!order?.pending && !order.pending.applyAfter;
  const waitingPerson = !closed && canWrite && waiting ? byId.get(waiting) ?? null : null;

  /** Lleva a un mensaje: abre su conversación, lo centra y pone el foco en el texto para revisarlo. */
  const goToMsg = (m: Msg) => {
    setModal(null);
    setTab(m.lane && byId.has(m.lane) ? m.lane : "todo");
    setTimeout(() => {
      const el = document.getElementById(`msg-${m.id}`);
      el?.scrollIntoView({ block: "center", behavior: "smooth" });
      el?.querySelector<HTMLElement>("textarea")?.focus({ preventScroll: true });
    }, 60);
  };
  /** Lleva al trabajo: en escritorio, a la columna lateral; en móvil, abre la hoja. */
  const goToWork = () => {
    if (window.matchMedia(NARROW).matches) { setModal("trabajo"); return; }
    const el = document.getElementById("trabajo");
    el?.scrollIntoView({ block: "start", behavior: "smooth" });
    el?.focus({ preventScroll: true });
  };
  const goToReply = (id: string) => {
    setTab(id);
    setTimeout(() => document.querySelector<HTMLTextAreaElement>(".cv-comp textarea")?.focus(), 60);
  };

  const need = draft
    ? { text: draft.lane && byId.get(draft.lane) ? t(`revisar el mensaje a ${first(byId.get(draft.lane)!.name)}`, `review the message to ${first(byId.get(draft.lane)!.name)}`) : t("revisar un mensaje del Gestor IA", "review a message from the AI manager"), go: () => goToMsg(draft) }
    : stepWaiting ? { text: t("confirmar un paso del trabajo", "confirm a work step"), go: goToWork }
    : waitingPerson ? { text: t(`responder a ${first(waitingPerson.name)}`, `reply to ${first(waitingPerson.name)}`), go: () => goToReply(waitingPerson.id) }
    : null;

  const steps = order ? stepsFor(order) : [];
  const nowIdx = steps.findIndex((s) => s.current);
  const nowStep = nowIdx >= 0 ? steps[nowIdx] : null;

  const work = (inSheet: boolean) => (
    <WorkBox threadId={thread.id} order={order} incident={!!incident} threshold={threshold} steps={steps}
      canWrite={canWrite && !closed} canApprove={canApprove} canOrder={canOrder && canWrite}
      ownerDraft={!!ownerDraft} onReview={() => ownerDraft && goToMsg(ownerDraft)}
      onOrder={() => setModal("encargar")} onDone={setNotice} id={inSheet ? undefined : "trabajo"} bare={inSheet} />
  );
  const peopleBox = (
    <PeopleBox participants={participants} threadId={thread.id} canWrite={canWrite && !closed} onAdd={() => setModal("persona")} onLink={setLink} onDone={setNotice} />
  );
  const details = (incident || rule) ? <DetailsBox incident={incident} rule={rule ?? null} threshold={threshold} /> : null;

  return (
    <div className="cv">
      <header className="cv-head">
        <div className="cv-head-main">
          <nav aria-label={t("Ruta", "Breadcrumb")} className="cv-crumb"><Link href="/panel/bandeja">{t("Bandeja", "Inbox")}</Link><span aria-hidden="true">/</span><span>{thread.ref}</span></nav>
          <h1>{thread.subject}</h1>
          <p className="cv-meta">
            <span className={`cv-state ${state.tone}`}><span className={`bj-dot ${state.tone}`} aria-hidden="true" />{state.label}</span>
            {thread.where && <span>{thread.where}</span>}
          </p>
        </div>
        {canWrite && (
          <div className="cv-head-act">
            {canOrder && <button type="button" className="btn acc" onClick={() => setModal("encargar")}>{t("Encargar a proveedor", "Assign to supplier")}</button>}
            <form action={stAction}>
              <input type="hidden" name="thread" value={thread.id} />
              <input type="hidden" name="status" value={closed ? "abierta" : "cerrada"} />
              {closed
                ? <button className="btn ghost" type="submit" disabled={stBusy}>{t("Reabrir caso", "Reopen case")}</button>
                : <MoreMenu label={t("Más acciones del caso", "More case actions")}>
                    <button type="submit" role="menuitem" disabled={stBusy}>{t("Cerrar caso", "Close case")}</button>
                  </MoreMenu>}
            </form>
          </div>
        )}
      </header>
      {need && (
        <button type="button" className="cv-need" onClick={need.go}>
          <span className="cv-need-dot" aria-hidden="true" />
          <span><b>{t("Te necesita:", "Needs you:")}</b> {need.text}</span>
          <span className="cv-need-go" aria-hidden="true">{t("Ver", "View")} ↓</span>
        </button>
      )}
      {stState.error && <p className="error" role="alert">{stState.error}</p>}
      {notice && <p className="ok-msg" role="status">{notice}</p>}

      <button type="button" className="cv-sum" onClick={() => setModal("trabajo")} aria-haspopup="dialog">
        <span className="cv-sum-t">
          <small>{order ? t(`Trabajo · paso ${nowIdx >= 0 ? nowIdx + 1 : steps.length} de ${steps.length}`, `Work · step ${nowIdx >= 0 ? nowIdx + 1 : steps.length} of ${steps.length}`) : t("Trabajo", "Work")}</small>
          <b>{order
            ? [nowStep ? (en ? nowStep.nowEn : nowStep.nowEs) : t("Terminado", "Finished"), order.supplier, order.quote != null ? eur(order.quote) : null].filter(Boolean).join(" · ")
            : incident ? t("Sin encargar a ningún proveedor", "Not assigned to a supplier") : t("Sin incidencia asociada", "No linked incident")}</b>
        </span>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 6 6 6-6 6" /></svg>
      </button>

      <div className="cv-grid">
        <section className="cv-main" aria-label={t("Conversación", "Conversation")}>
          {!closed && <Pilot threadId={thread.id} paused={thread.aiPaused} canWrite={canWrite} canPrepare={canWrite && thread.needsReply && !messages.some((m) => m.status === "aprobacion" || m.status === "programado")} onDone={setNotice} />}
          <div className="bj-tabs cv-tabs" role="tablist" aria-label={t("Con quién se habla", "Who you're talking to")}>
            {people.map((p) => (
              <button key={p.id} type="button" role="tab" id={`${tabsId}-${p.id}`} aria-selected={tab === p.id} aria-controls={`${tabsId}-panel`} onClick={() => setTab(p.id)}>
                {first(p.name)} <span className="cv-tab-role">· {L(ROLE[p.role] ?? ROLE.otro)}</span>
                {tabCount(p.id) > 0 && <span className="bj-n bj-n-no" aria-label={t("necesita atención", "needs attention")}> ●</span>}
              </button>
            ))}
            <button type="button" role="tab" id={`${tabsId}-todo`} aria-selected={tab === "todo"} aria-controls={`${tabsId}-panel`} onClick={() => setTab("todo")}>{t("Todo el caso", "Whole case")}</button>
          </div>

          <div id={`${tabsId}-panel`} role="tabpanel" aria-labelledby={`${tabsId}-${tab}`}>
            <p className="cv-ctx">
              {lane
                ? t(`Hablando con ${lane.name} por ${L(VIA[lane.channel] ?? VIA.enlace)} · solo ve esta conversación`, `Talking to ${lane.name} by ${L(VIA[lane.channel] ?? VIA.enlace)} · they only see this conversation`)
                : t("Vista completa del caso · solo la ve tu equipo", "Whole case · only your team sees it")}
            </p>

            <ol className="cv-msgs" aria-label={t("Mensajes", "Messages")}>
              {shown.length === 0 && <li className="cv-empty">{lane ? t(`Aún no hay mensajes con ${first(lane.name)}.`, `No messages with ${first(lane.name)} yet.`) : t("Aún no hay mensajes en este caso.", "No messages in this case yet.")}</li>}
              {shown.map((m) => <MessageItem key={m.id} m={m} byId={byId} showLane={!lane} threadId={thread.id} canApprove={canApprove && !closed} canUndo={canWrite} onDone={setNotice} />)}
            </ol>

            {canWrite && !closed && <Composer key={tab} threadId={thread.id} lane={lane} onDone={setNotice} />}
            {closed && <p className="cv-closed">{t("Caso cerrado. Reábrelo para seguir escribiendo.", "Case closed. Reopen it to keep writing.")}</p>}
          </div>

          <button type="button" className="cv-sum cv-sum-end" onClick={() => setModal("gente")} aria-haspopup="dialog">
            <span className="cv-sum-t">
              <b>{details ? t("Personas y detalles del caso", "People and case details") : t("Personas del caso", "People in the case")}</b>
              <small>{people.map((p) => first(p.name)).join(", ") || t("Nadie más todavía", "No one else yet")}</small>
            </span>
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m9 6 6 6-6 6" /></svg>
          </button>
        </section>

        <aside className="cv-side" aria-label={t("Detalles del caso", "Case details")}>
          {work(false)}
          {peopleBox}
          {details}
        </aside>
      </div>

      <Modal open={modal === "trabajo"} onClose={() => setModal(null)} title={t("Trabajo", "Work")}>
        <div className="cv-sheet">{work(true)}</div>
      </Modal>
      <Modal open={modal === "gente"} onClose={() => setModal(null)} title={details ? t("Personas y detalles", "People and details") : t("Personas", "People")}>
        <div className="cv-sheet">{peopleBox}{details}</div>
      </Modal>
      {modal === "encargar" && incident && suggest && (
        <OrderModal threadId={thread.id} incident={incident} suggest={suggest} onClose={() => setModal(null)} onDone={(s) => { setModal(null); setNotice(s.message ?? null); if (s.data?.link) setLink(String(s.data.link)); }} />
      )}
      {modal === "persona" && (
        <PersonModal threadId={thread.id} onClose={() => setModal(null)} onDone={(s) => { setModal(null); setNotice(s.message ?? null); if (s.data?.link) setLink(String(s.data.link)); }} />
      )}
      <Modal open={!!link} onClose={() => setLink(null)} title={t("Enlace seguro", "Secure link")}
        description={t("Compártelo solo con esa persona. Por seguridad no lo guardamos: si lo pierdes, crea uno nuevo.", "Share it only with that person. For security we don't store it: if you lose it, create a new one.")}>
        {link && <CopyLink link={link} onClose={() => setLink(null)} />}
      </Modal>
    </div>
  );
}

/** El trabajo con el proveedor: paso del Gestor IA, datos, acciones y en qué paso está. Va en la columna lateral o en una hoja. */
function WorkBox({ threadId, order, incident, threshold, steps, canWrite, canApprove, canOrder, ownerDraft, onReview, onOrder, onDone, id, bare }: {
  threadId: string; order: Order | null; incident: boolean; threshold: number; steps: ReturnType<typeof stepsFor>;
  canWrite: boolean; canApprove: boolean; canOrder: boolean; ownerDraft: boolean; onReview: () => void; onOrder: () => void; onDone: (s: string | null) => void;
  id?: string; bare?: boolean;
}) {
  const t = useT();
  const en = useLang() === "en";
  const ready = !!order && order.status === "presupuestada" && order.ownerNeeded && ownerDraft;
  return (
    <section className={bare ? "cv-box bare" : "card cv-box"} id={id} tabIndex={id ? -1 : undefined} aria-label={bare ? undefined : t("Trabajo", "Work")}>
      {!bare && <h2>{t("Trabajo", "Work")}</h2>}
      {order ? (
        <>
          {order.pending && <OrderStepCard threadId={threadId} orderId={order.id} p={order.pending} canWrite={canWrite} canApprove={canApprove} onDone={onDone} />}
          <dl className="cv-dl">
            <dt>{t("Proveedor", "Supplier")}</dt><dd>{order.supplier ?? "—"}</dd>
            {order.quote != null && <><dt>{t("Presupuesto", "Quote")}</dt><dd>{eur(order.quote)}</dd></>}
            {order.scheduled && <><dt>{t("Cita", "Visit")}</dt><dd>{new Date(order.scheduled).toLocaleString(en ? "en-GB" : "es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" })}</dd></>}
          </dl>
          {!(ready && canWrite) && <p className="cv-next">{order.next}</p>}
          {canWrite && <OrderButtons threadId={threadId} order={order} threshold={threshold} canApprove={canApprove} ready={ready} onReview={onReview} onDone={onDone} />}
          <ol className="cv-steps" aria-label={t("Pasos del trabajo", "Work steps")}>
            {steps.map((s) => (
              <li key={s.es} className={s.done ? "done" : s.current ? "now" : ""}>
                <span aria-hidden="true">{s.done ? "✓" : s.current ? "" : "○"}</span>
                {s.current
                  ? <>{en ? s.nowEn : s.nowEs}<small className="cv-step-now"> · {t("pendiente", "pending")}</small></>
                  : <>{en ? s.en : s.es}{s.done && <span className="sr-only"> ({t("hecho", "done")})</span>}</>}
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="cv-muted">
          {incident ? t("Aún no se ha encargado a ningún proveedor.", "Not assigned to a supplier yet.") : t("Este caso no tiene una incidencia asociada.", "This case has no linked incident.")}
          {canOrder && incident && <> <button type="button" className="linkish" onClick={onOrder}>{t("Encargar ahora", "Assign now")}</button></>}
        </p>
      )}
    </section>
  );
}

function PeopleBox({ participants, threadId, canWrite, onAdd, onLink, onDone }: { participants: Person[]; threadId: string; canWrite: boolean; onAdd: () => void; onLink: (l: string) => void; onDone: (s: string | null) => void }) {
  const t = useT();
  return (
    <section className="card cv-box" aria-label={t("Personas", "People")}>
      <div className="cv-box-h">
        <h2>{t("Personas", "People")}</h2>
        {canWrite && <button type="button" className="linkish" onClick={onAdd}>{t("Añadir", "Add")}</button>}
      </div>
      <ul className="cv-people">
        {participants.map((p) => <PersonRow key={p.id} p={p} threadId={threadId} canWrite={canWrite} onLink={onLink} onDone={onDone} />)}
        {participants.length === 0 && <li className="cv-muted">{t("Nadie más en el caso todavía.", "No one else in the case yet.")}</li>}
      </ul>
      <p className="cv-fine">{t("Cada persona solo ve su conversación. Nunca ven el teléfono ni el correo de los demás.", "Each person only sees their own conversation. They never see the others' phone or email.")}</p>
    </section>
  );
}

/** La incidencia y la regla que se le aplica, juntas. Los motivos de la regla, en un modal para no alargar la columna. */
function DetailsBox({ incident, rule, threshold }: { incident: { title: string; description: string | null } | null; rule: AppliedRule | null; threshold: number }) {
  const t = useT();
  const en = useLang() === "en";
  const L = (p: [string, string]) => (en ? p[1] : p[0]);
  const [why, setWhy] = useState(false);
  return (
    <section className="card cv-box" aria-label={t("Detalles", "Details")}>
      <h2>{t("Detalles", "Details")}</h2>
      {incident && <div className="cv-detail-inc"><p className="cv-inc-t">{incident.title}</p>{incident.description && <p className="cv-muted">{incident.description}</p>}</div>}
      {rule ? (
        <div className="cv-detail-rule">
          <p><span className={`rl-mode ${rule.mode}`}>{L(MODE_LABEL[rule.mode])}</span> {L(rule.label)} · {rule.who === "propietario" ? t("decide el propietario", "the owner decides") : t("decide el Gestor IA", "the AI manager decides")}</p>
          <button type="button" className="linkish" onClick={() => setWhy(true)} aria-haspopup="dialog">{t("¿Por qué?", "Why?")}</button>
          <Modal open={why} onClose={() => setWhy(false)} title={t("Regla aplicada", "Rule applied")} description={L(rule.label)}
            footer={<Link href="/panel/ajustes/reglas" className="btn ghost">{rule.canEdit ? t("Editar reglas", "Edit rules") : t("Ver reglas", "View rules")}</Link>}>
            <p className="cv-rule-mode"><span className={`rl-mode ${rule.mode}`}>{L(MODE_LABEL[rule.mode])}</span>{rule.who === "propietario" ? t("Decide el propietario.", "The owner decides.") : L(MODE_HINT[rule.mode])}</p>
            {rule.reasons.length > 0 && <ul className="cv-rule-why">{rule.reasons.map((r) => <li key={r[0]}>{L(r)}</li>)}</ul>}
          </Modal>
        </div>
      ) : (
        incident && <p className="cv-fine">{t(`Presupuestos de más de ${eur(threshold)}: decide el propietario.`, `Quotes over ${eur(threshold)}: the owner decides.`)}</p>
      )}
    </section>
  );
}

function MessageItem({ m, byId, showLane, threadId, canApprove, canUndo, onDone }: { m: Msg; byId: Map<string, Person>; showLane: boolean; threadId: string; canApprove: boolean; canUndo: boolean; onDone: (s: string | null) => void }) {
  const t = useT();
  const en = useLang() === "en";
  const to = m.lane ? byId.get(m.lane) : null;
  const [now] = useState(() => Date.now());
  const time = <time dateTime={m.at} suppressHydrationWarning>{when(m.at, now, en)}</time>;

  if (m.direction === "sistema") {
    return <li className="cv-sys"><span>{to ? t(`Aviso a ${first(to.name)}: `, `Notice to ${first(to.name)}: `) : ""}{m.body} · {time}</span></li>;
  }
  const aiNote = m.direction === "interno" && m.author === "ia";
  const from = m.direction === "entrante" ? byId.get(m.authorParticipant ?? "")?.name ?? t("Participante", "Participant")
    : aiNote ? t("Gestor IA · nota interna", "AI manager · internal note")
    : m.direction === "interno" ? t("Nota interna", "Internal note")
    : m.ai || m.author === "ia" ? t("Gestor IA", "AI manager") : t("Tu equipo", "Your team");
  const role = m.direction === "entrante" && to ? (en ? ROLE[to.role]?.[1] : ROLE[to.role]?.[0]) : null;
  const status = STATUS[m.status];
  const cls = m.direction === "entrante" ? "in" : m.direction === "interno" ? "note" : "out";
  const initials = m.direction === "entrante" ? first(from)[0]?.toUpperCase() : aiNote ? "IA" : m.direction === "interno" ? "N" : m.ai || m.author === "ia" ? "IA" : "E";
  // Las notas del Gestor IA guardan los motivos aparte: se enseña la frase y la lista, sin repetir.
  const body = aiNote && m.reasons?.length ? m.body.split("\n")[0] : m.body;
  const sched = m.status === "programado";

  return (
    <li id={`msg-${m.id}`} className={`cv-msg ${cls}${aiNote ? " ai" : ""}${m.status === "aprobacion" ? " pending" : ""}${sched ? " sched" : ""}`}>
      <span className={`bj-av cv-av${to && m.direction === "entrante" ? ` r-${to.role}` : ""}`} aria-hidden="true">{initials}</span>
      <div className="cv-msg-b">
        <p className="cv-msg-h">
          <b>{from}</b>
          {role && <span className="cv-muted"> · {role}</span>}
          {showLane && to && m.direction === "saliente" && <span className="cv-to"> → {to.name}</span>}
          <span className="cv-msg-t">{time}{m.direction === "saliente" && !sched && status?.[0] ? ` · ${en ? status[1] : status[0]}` : ""}</span>
        </p>
        {m.status === "aprobacion" && canApprove ? <ReviewForm m={m} threadId={threadId} onDone={onDone} /> : <p className="cv-msg-p">{body}</p>}
        {aiNote && m.reasons && m.reasons.length > 0 && <Reasons reasons={m.reasons} title={t("Por qué", "Why")} />}
        {sched && m.sendAfter && <Scheduled m={m} threadId={threadId} canUndo={canUndo} onDone={onDone} />}
        {m.status === "aprobacion" && !canApprove && <p className="cv-flag warn">{t("Pendiente de aprobación", "Waiting for approval")}</p>}
        {m.status === "fallido" && <p className="cv-flag no">{t("No se ha podido entregar", "Could not be delivered")}{m.error ? `: ${m.error}` : "."}</p>}
      </div>
    </li>
  );
}

function ReviewForm({ m, threadId, onDone }: { m: Msg; threadId: string; onDone: (s: string | null) => void }) {
  const t = useT();
  const [state, action, busy] = useActionState<ActionState, FormData>(reviewMessageAction, {});
  useDone(state, (s) => onDone(s.message ?? null));
  const id = useId();
  return (
    <form action={action} className="cv-review">
      <p className="cv-flag warn">{t("El Gestor IA espera tu visto bueno para enviarlo. Puedes corregirlo.", "The AI manager is waiting for your OK to send it. You can edit it.")}</p>
      {m.reasons && m.reasons.length > 0 && <Reasons reasons={m.reasons} title={t("Por qué te lo pregunta", "Why it's asking you")} />}
      <input type="hidden" name="thread" value={threadId} />
      <input type="hidden" name="message" value={m.id} />
      <label htmlFor={id} className="sr-only">{t("Texto del mensaje", "Message text")}</label>
      <textarea id={id} name="body" className="input" defaultValue={m.body} rows={Math.min(8, Math.max(3, Math.ceil(m.body.length / 80) + 1))} maxLength={4000} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <div className="cv-review-act">
        <button className="btn acc" type="submit" name="decision" value="aprobar" disabled={busy}>{busy ? t("Enviando…", "Sending…") : t("Aprobar y enviar", "Approve and send")}</button>
        <button className="btn ghost" type="submit" name="decision" value="descartar" disabled={busy} formNoValidate>{t("Descartar", "Discard")}</button>
      </div>
    </form>
  );
}

/** Los motivos concretos de una decisión del Gestor IA (nunca un porcentaje). */
function Reasons({ reasons, title }: { reasons: [string, string][]; title: string }) {
  const en = useLang() === "en";
  return (
    <div className="cv-why-ai">
      <p>{title}</p>
      <ul>{reasons.map((r, i) => <li key={i}>{en ? r[1] : r[0]}</li>)}</ul>
    </div>
  );
}

/** Mensaje que el Gestor IA envía solo: cuenta atrás y «Deshacer» hasta que sale. */
/** Segundos que faltan hasta `iso` y el texto «1:45». Se actualiza cada segundo mientras queda tiempo. */
function useCountdown(iso: string | null) {
  const [now, setNow] = useState(() => Date.now());
  const left = iso ? Math.max(0, Math.round((new Date(iso).getTime() - now) / 1000)) : 0;
  useEffect(() => {
    if (left <= 0) return;
    const i = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(i);
  }, [left]);
  return { left, clock: `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}` };
}

/** El paso del Gestor IA en la orden: cuenta atrás con «Deshacer», o «Confirmar» y «Descartar» si es una propuesta. */
function OrderStepCard({ threadId, orderId, p, canWrite, canApprove, onDone }: { threadId: string; orderId: string; p: OrderPending; canWrite: boolean; canApprove: boolean; onDone: (s: string | null) => void }) {
  const t = useT();
  const en = useLang() === "en";
  const { left, clock } = useCountdown(p.applyAfter);
  const [state, action, busy] = useActionState<ActionState, FormData>(orderStepAction, {});
  useDone(state, (s) => onDone(s.message ?? null));
  const label = en ? p.label[1] : p.label[0];
  const timed = !!p.applyAfter;
  const blocked = p.needsApprove && !canApprove;
  return (
    <form action={action} className={`cv-step${timed ? " timed" : ""}`}>
      <input type="hidden" name="thread" value={threadId} />
      <input type="hidden" name="order" value={orderId} />
      <p className="cv-step-h">
        <span className="cv-step-ic" aria-hidden="true">IA</span>
        {timed
          ? left > 0
            ? <span>{t("El Gestor IA va a", "The AI manager will")} <b>{label.toLowerCase()}</b> {t("en", "in")} <b className="cv-clock" suppressHydrationWarning>{clock}</b></span>
            : <span role="status">{t("Aplicando:", "Applying:")} <b>{label.toLowerCase()}</b>…</span>
          : <span>{t("El Gestor IA propone:", "The AI manager proposes:")} <b>{label}</b></span>}
      </p>
      <Reasons reasons={p.reasons} title={timed ? t("Por qué", "Why") : t("Por qué te lo pregunta", "Why it's asking you")} />
      {canWrite && (timed ? left > 0 : true) && (
        <div className="cv-step-act">
          {timed
            ? <button type="submit" name="decision" value="deshacer" className="btn ghost sm" disabled={busy}>{busy ? t("Deshaciendo…", "Undoing…") : t("Deshacer", "Undo")}</button>
            : <>
                <button type="submit" name="decision" value="confirmar" className="btn acc sm" disabled={busy || blocked}>{busy ? t("Aplicando…", "Applying…") : t("Confirmar", "Confirm")}</button>
                <button type="submit" name="decision" value="descartar" className="btn ghost sm" disabled={busy}>{t("Descartar", "Discard")}</button>
              </>}
        </div>
      )}
      {blocked && !timed && <p className="cv-fine">{t("Confirmarlo lo hace alguien con permiso para aprobar.", "Someone with approval rights has to confirm it.")}</p>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}

function Scheduled({ m, threadId, canUndo, onDone }: { m: Msg; threadId: string; canUndo: boolean; onDone: (s: string | null) => void }) {
  const t = useT();
  const { left, clock } = useCountdown(m.sendAfter);
  const [state, action, busy] = useActionState<ActionState, FormData>(undoMessageAction, {});
  useDone(state, (s) => onDone(s.message ?? null));
  if (left <= 0) return <p className="cv-sched" role="status">{t("Enviado por el Gestor IA.", "Sent by the AI manager.")}</p>;
  return (
    <form action={action} className="cv-sched">
      <input type="hidden" name="thread" value={threadId} />
      <input type="hidden" name="message" value={m.id} />
      <span aria-live="off">{t("El Gestor IA lo envía solo en", "The AI manager sends it on its own in")} <b className="cv-clock" suppressHydrationWarning>{clock}</b></span>
      {canUndo && <button type="submit" className="btn ghost sm" disabled={busy}>{busy ? t("Deshaciendo…", "Undoing…") : t("Deshacer", "Undo")}</button>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}

/** Quién lleva el caso: el Gestor IA (según tus reglas) o tú. Y pedirle una respuesta cuando alguien espera. */
function Pilot({ threadId, paused, canWrite, canPrepare, onDone }: { threadId: string; paused: boolean; canWrite: boolean; canPrepare: boolean; onDone: (s: string | null) => void }) {
  const t = useT();
  const [cState, cAction, cBusy] = useActionState<ActionState, FormData>(caseControlAction, {});
  const [pState, pAction, pBusy] = useActionState<ActionState, FormData>(prepareReplyAction, {});
  useDone(cState, (s) => onDone(s.message ?? null));
  useDone(pState, (s) => onDone(s.message ?? null));
  return (
    <div className={`cv-pilot slim${paused ? " off" : ""}`}>
      <span className="cv-pilot-ic" aria-hidden="true">{paused ? "Tú" : "IA"}</span>
      <p className="cv-pilot-t">
        <b>{paused ? t("Lo llevas tú", "You're handling it") : t("Gestor IA activo", "AI manager on")}</b>
        <span>{paused ? t("no responde hasta que se lo devuelvas", "won't reply until you hand it back") : t("responde según tus reglas", "replies by your rules")}</span>
      </p>
      {canWrite && (
        <div className="cv-pilot-act">
          {canPrepare && (
            <form action={pAction}>
              <input type="hidden" name="thread" value={threadId} />
              <button type="submit" className="btn acc sm" disabled={pBusy}>{pBusy ? t("Preparando…", "Preparing…") : t("Preparar respuesta", "Draft a reply")}</button>
            </form>
          )}
          <form action={cAction}>
            <input type="hidden" name="thread" value={threadId} />
            <input type="hidden" name="take" value={paused ? "0" : "1"} />
            <button type="submit" className="btn ghost sm" disabled={cBusy}>{paused ? t("Devolver al Gestor IA", "Hand back to AI") : t("Tomar el control", "Take over")}</button>
          </form>
        </div>
      )}
      {(cState.error || pState.error) && <p className="error" role="alert">{cState.error ?? pState.error}</p>}
    </div>
  );
}

function Composer({ threadId, lane, onDone }: { threadId: string; lane: Person | null; onDone: (s: string | null) => void }) {
  const t = useT();
  const en = useLang() === "en";
  const [note, setNote] = useState(!lane);
  const [body, setBody] = useState("");
  const [state, action, busy] = useActionState<ActionState, FormData>(sendCaseMessageAction, {});
  useDone(state, (s) => { setBody(""); onDone(s.message ?? null); });
  const id = useId();
  const via = lane ? (en ? VIA[lane.channel]?.[1] : VIA[lane.channel]?.[0]) ?? "" : "";
  // En «Todo el caso» solo se escriben notas internas: se recoge en un botón para que no tape la conversación.
  const [open, setOpen] = useState(!!lane);
  useDone(state, () => { if (!lane) setOpen(false); });
  if (!open) {
    return <button type="button" className="cv-addnote" onClick={() => setOpen(true)}>+ {t("Añadir nota interna", "Add internal note")}</button>;
  }
  return (
    <form action={action} className={`cv-comp${note ? " note" : ""}`}>
      <input type="hidden" name="thread" value={threadId} />
      <input type="hidden" name="lane" value={note || !lane ? "" : lane.id} />
      <div className="cv-comp-mode" role="radiogroup" aria-label={t("Tipo de mensaje", "Message type")}>
        {lane && <button type="button" role="radio" aria-checked={!note} onClick={() => setNote(false)}>{t(`Mensaje a ${first(lane.name)}`, `Message to ${first(lane.name)}`)}</button>}
        <button type="button" role="radio" aria-checked={note} onClick={() => setNote(true)}>{t("Nota interna", "Internal note")}</button>
      </div>
      <label htmlFor={id} className="sr-only">{note ? t("Nota interna", "Internal note") : t(`Mensaje a ${lane?.name}`, `Message to ${lane?.name}`)}</label>
      <textarea id={id} name="body" rows={3} maxLength={4000} value={body} onChange={(e) => setBody(e.target.value)} autoFocus={!lane}
        placeholder={note ? t("Nota solo para tu equipo…", "Note for your team only…") : t(`Escribe a ${first(lane!.name)}…`, `Write to ${first(lane!.name)}…`)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit(); }} />
      {state.error && <p className="error" role="alert">{state.error}</p>}
      <div className="cv-comp-foot">
        <span className="cv-fine">{note ? t("Nadie de fuera la verá.", "No one outside will see it.") : t(`Le llega por ${via}. Solo lo ve ${first(lane!.name)}.`, `Goes by ${via}. Only ${first(lane!.name)} sees it.`)}</span>
        <span className="cv-comp-btns">
          {!lane && <button className="btn ghost" type="button" onClick={() => { setBody(""); setOpen(false); }}>{t("Cancelar", "Cancel")}</button>}
          <button className="btn acc" type="submit" disabled={busy || !body.trim()}>{busy ? t("Enviando…", "Sending…") : note ? t("Guardar nota", "Save note") : t("Enviar", "Send")}</button>
        </span>
      </div>
    </form>
  );
}

function OrderButtons({ threadId, order, threshold, canApprove, ready, onReview, onDone }: { threadId: string; order: Order; threshold: number; canApprove: boolean; ready: boolean; onReview: () => void; onDone: (s: string | null) => void }) {
  const t = useT();
  const [state, action, busy] = useActionState<ActionState, FormData>(caseOrderAction, {});
  useDone(state, (s) => onDone(s.message ?? null));
  const buttons: [string, string, string][] = [];
  if (order.status === "borrador") buttons.push(["enviar", t("Enviar al proveedor", "Send to supplier"), "acc"]);
  if (order.status === "presupuestada") {
    // Si el Gestor IA ya preparó el mensaje al propietario, no se repite el botón: se lleva a revisarlo.
    if (order.ownerNeeded && !ready) buttons.push(["propietario", t("Pedir al propietario", "Ask the owner"), "acc"]);
    if (canApprove) buttons.push(["aprobar", order.ownerNeeded ? t("Aprobar igualmente", "Approve anyway") : t(`Aprobar ${order.quote != null ? eur(order.quote) : ""}`, `Approve ${order.quote != null ? eur(order.quote) : ""}`), order.ownerNeeded ? "ghost" : "acc"]);
  }
  if (order.status === "hecha") { buttons.push(["verificar", t("Confirmar que está resuelto", "Confirm it's fixed"), "acc"]); buttons.push(["no_resuelto", t("No está resuelto", "Not fixed"), "ghost"]); }
  const cancellable = !["rechazada", "verificada", "cancelada"].includes(order.status);
  if (!buttons.length && !cancellable) return null;
  return (
    <form action={action} className="cv-order-act">
      <input type="hidden" name="thread" value={threadId} />
      <input type="hidden" name="order" value={order.id} />
      {ready && (
        <button type="button" className="cv-ready" onClick={onReview}>
          <span>{t("Mensaje al propietario listo", "Message to the owner ready")}</span>
          <span className="cv-ready-go">{t("Revisar", "Review")} ↑</span>
        </button>
      )}
      {order.ownerNeeded && !ready && <p className="cv-fine">{t(`Supera los ${eur(threshold)}: según tus reglas, decide el propietario.`, `Over ${eur(threshold)}: under your rules, the owner decides.`)}</p>}
      {buttons.map(([a, label, kind]) => <button key={a} className={`btn ${kind}`} type="submit" name="action" value={a} disabled={busy}>{label}</button>)}
      {cancellable && <button className="btn ghost cv-cancel" type="submit" name="action" value="cancelar" disabled={busy}
        onClick={(e) => { if (!confirm(t("¿Cancelar este encargo? Se avisará al proveedor.", "Cancel this job? The supplier will be told."))) e.preventDefault(); }}>{t("Cancelar encargo", "Cancel job")}</button>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}

function PersonRow({ p, threadId, canWrite, onLink, onDone }: { p: Person; threadId: string; canWrite: boolean; onLink: (l: string) => void; onDone: (s: string | null) => void }) {
  const t = useT();
  const en = useLang() === "en";
  const [state, action, busy] = useActionState<ActionState, FormData>(casePersonAccessAction, {});
  const [ask, setAsk] = useState(false);
  useDone(state, (s) => { setAsk(false); if (s.data?.link) onLink(String(s.data.link)); else onDone(s.message ?? null); });
  const formId = useId();
  return (
    <li className={p.revoked ? "off" : ""}>
      <span className={`bj-av r-${p.role}`} aria-hidden="true">{first(p.name)[0]?.toUpperCase()}</span>
      <span className="cv-person">
        <b>{p.name}</b>
        <span className="cv-muted">{en ? ROLE[p.role]?.[1] : ROLE[p.role]?.[0]} · {p.revoked ? t("sin acceso", "no access") : (en ? (VIA[p.channel] ?? VIA.enlace)[1] : (VIA[p.channel] ?? VIA.enlace)[0])}</span>
      </span>
      {canWrite && (
        <form action={action} id={formId} className="cv-person-act">
          <input type="hidden" name="thread" value={threadId} />
          <input type="hidden" name="participant" value={p.id} />
          <MoreMenu label={t(`Acciones para ${p.name}`, `Actions for ${p.name}`)}>
            <button type="submit" role="menuitem" name="do" value="enlace" disabled={busy}>{p.revoked ? t("Dar acceso", "Give access") : t("Nuevo enlace seguro", "New secure link")}</button>
            {!p.revoked && <button type="button" role="menuitem" className="no" onClick={() => setAsk(true)}>{t("Quitar del caso…", "Remove from case…")}</button>}
          </MoreMenu>
          <Modal open={ask} onClose={() => setAsk(false)} title={t(`¿Quitar a ${p.name} del caso?`, `Remove ${p.name} from the case?`)}
            description={t("Su enlace dejará de funcionar y no verá mensajes nuevos. Puedes volver a darle acceso cuando quieras.", "Their link will stop working and they won't see new messages. You can give access again at any time.")}
            footer={<>
              <button type="button" className="btn ghost" onClick={() => setAsk(false)}>{t("Cancelar", "Cancel")}</button>
              <button type="submit" form={formId} name="do" value="quitar" className="btn danger" disabled={busy}>{busy ? t("Quitando…", "Removing…") : t("Quitar acceso", "Remove access")}</button>
            </>}>
            {state.error && <p className="error" role="alert">{state.error}</p>}
          </Modal>
        </form>
      )}
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </li>
  );
}

function OrderModal({ threadId, incident, suggest, onClose, onDone }: { threadId: string; incident: { id: string; title: string; description: string | null }; suggest: { trade: string; suppliers: Pick[] }; onClose: () => void; onDone: (s: ActionState) => void }) {
  const t = useT();
  const [state, action, busy] = useActionState<ActionState, FormData>(createCaseOrderAction, {});
  useDone(state, onDone);
  const [chosen, setChosen] = useState(suggest.suppliers[0]?.id ?? "");
  const fits = suggest.suppliers.filter((s) => s.fit);
  const rest = suggest.suppliers.filter((s) => !s.fit);
  const group = (list: Pick[]) => list.map((s) => (
    <label key={s.id} className={`cv-pick${chosen === s.id ? " on" : ""}`}>
      <input type="radio" name="supplier" value={s.id} checked={chosen === s.id} onChange={() => setChosen(s.id)} />
      <span><b>{s.name}</b>{s.company && <span className="cv-muted"> · {s.company}</span>}{s.why && <span className="cv-fine cv-why">{s.why}</span>}</span>
    </label>
  ));
  return (
    <Modal open onClose={onClose} size="lg" title={t("Encargar a proveedor", "Assign to supplier")}
      description={t(`Parece un trabajo de ${suggest.trade.toLowerCase()}. El proveedor recibe solo lo necesario: nunca el teléfono del inquilino ni del propietario.`, `Looks like a ${suggest.trade.toLowerCase()} job. The supplier only gets what they need: never the tenant's or owner's phone.`)}>
      {suggest.suppliers.length === 0 ? (
        <p className="cv-muted">{t("No tienes proveedores activos. ", "You have no active suppliers. ")}<Link href="/panel/proveedores">{t("Añade uno en Proveedores", "Add one in Suppliers")}</Link>.</p>
      ) : (
        <form action={action} className="sp-form cv-form">
          <input type="hidden" name="thread" value={threadId} />
          <input type="hidden" name="incident" value={incident.id} />
          <fieldset className="cv-picks">
            <legend>{t("Proveedor", "Supplier")}</legend>
            {fits.length > 0 && <p className="cv-fine">{t("Los que mejor encajan", "Best fit")}</p>}
            {group(fits)}
            {rest.length > 0 && <p className="cv-fine">{fits.length ? t("Otros proveedores activos", "Other active suppliers") : t("Ninguno tiene ese oficio; puedes elegir otro", "None has that trade; you can pick another")}</p>}
            {group(rest)}
          </fieldset>
          <label className="field">{t("Qué hay que hacer", "What needs doing")}
            <textarea className="input" name="description" rows={3} required minLength={3} maxLength={2000} defaultValue={[incident.title, incident.description].filter(Boolean).join(". ")} />
          </label>
          <label className="field">{t("Cómo entrar (opcional)", "How to get in (optional)")}
            <input className="input" name="access" maxLength={600} placeholder={t("Llaves en portería, llamar antes…", "Keys at the porter's, call first…")} />
          </label>
          <label className="cv-check"><input type="checkbox" name="quote" value="1" defaultChecked /> {t("Pedir presupuesto antes de hacerlo", "Ask for a quote before doing it")}</label>
          {state.error && <p className="error" role="alert">{state.error}</p>}
          <div className="md-foot sp-foot">
            <button type="button" className="btn ghost" onClick={onClose}>{t("Cancelar", "Cancel")}</button>
            <button type="submit" className="btn ghost" name="send" value="0" disabled={busy || !chosen}>{t("Guardar borrador", "Save draft")}</button>
            <button type="submit" className="btn acc" name="send" value="1" disabled={busy || !chosen}>{busy ? t("Encargando…", "Assigning…") : t("Encargar y avisar", "Assign and notify")}</button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function PersonModal({ threadId, onClose, onDone }: { threadId: string; onClose: () => void; onDone: (s: ActionState) => void }) {
  const t = useT();
  const [state, action, busy] = useActionState<ActionState, FormData>(addCasePersonAction, {});
  useDone(state, onDone);
  return (
    <Modal open onClose={onClose} title={t("Añadir persona al caso", "Add someone to the case")}
      description={t("Tendrá su propia conversación con el Gestor IA. No verá a los demás ni sus datos.", "They'll have their own conversation with the AI manager. They won't see the others or their details.")}>
      <form action={action} className="sp-form cv-form">
        <input type="hidden" name="thread" value={threadId} />
        <label className="field">{t("Papel en el caso", "Role in the case")}
          <select className="input" name="role" defaultValue="propietario">
            <option value="propietario">{t("Propietario", "Owner")}</option>
            <option value="inquilino">{t("Inquilino", "Tenant")}</option>
            <option value="residente">{t("Residente", "Resident")}</option>
            <option value="otro">{t("Otro contacto", "Other contact")}</option>
          </select>
        </label>
        <label className="field">{t("Nombre", "Name")}<input className="input" name="name" required maxLength={160} autoComplete="off" /></label>
        <div className="sp-2">
          <label className="field">{t("Móvil (opcional)", "Mobile (optional)")}<input className="input" name="phone" type="tel" inputMode="tel" maxLength={30} autoComplete="off" /></label>
          <label className="field">{t("Correo (opcional)", "Email (optional)")}<input className="input" name="email" type="email" maxLength={200} autoComplete="off" /></label>
        </div>
        <p className="cv-fine">{t("Para proveedores, usa «Encargar a proveedor»: así entran con su orden de trabajo.", "For suppliers, use «Assign to supplier» so they join with their work order.")}</p>
        {state.error && <p className="error" role="alert">{state.error}</p>}
        <div className="md-foot sp-foot">
          <button type="button" className="btn ghost" onClick={onClose}>{t("Cancelar", "Cancel")}</button>
          <button type="submit" className="btn acc" disabled={busy}>{busy ? t("Añadiendo…", "Adding…") : t("Añadir", "Add")}</button>
        </div>
      </form>
    </Modal>
  );
}

function CopyLink({ link, onClose }: { link: string; onClose: () => void }) {
  const t = useT();
  const [copied, setCopied] = useState(false);
  const id = useId();
  return (
    <div className="cv-form">
      <label htmlFor={id} className="sr-only">{t("Enlace", "Link")}</label>
      <input id={id} className="input" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
      <p className="cv-fine" role="status">{copied ? t("Copiado.", "Copied.") : ""}</p>
      <div className="md-foot sp-foot">
        <button type="button" className="btn ghost" onClick={onClose}>{t("Cerrar", "Close")}</button>
        <button type="button" className="btn acc" onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } }}>{t("Copiar enlace", "Copy link")}</button>
      </div>
    </div>
  );
}

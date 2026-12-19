"use client";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { decideRunAction, proposeImprovementsAction, saveInstructionsAction, saveVisitSettingsAction, setSendSettingsAction, trialAction } from "@/app/panel/agent-actions";
import type { ActionState } from "@/app/panel/actions";

/** «Qué hace»: las instrucciones en texto. Al guardar, el agente las convierte en reglas que la agencia revisa. */
export function InstructionsForm({ initial, updated, canEdit, kind = "interesados" }: { initial: string; updated: string | null; canEdit: boolean; kind?: string }) {
  const t = useT();
  const [s, action, busy] = useActionState(saveInstructionsAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="kind" value={kind} />
      <label className="sr" htmlFor="ag-ins">{t("Instrucciones del agente", "Agent instructions")}</label>
      <textarea id="ag-ins" name="instructions" className="ag-text" defaultValue={initial} readOnly={!canEdit} maxLength={6000} />
      <div className="ag-under">
        <span>{updated ?? t("Texto de partida de Urbalens", "Urbalens starter text")}</span>
        {canEdit && <button className="btn ghost sm" type="submit" disabled={busy}>{busy ? t("Entendiendo…", "Understanding…") : t("Guardar y entender", "Save and understand")}</button>}
      </div>
      {s.error && <p className="error" role="alert">{s.error}</p>}
      {s.ok && <p className="ok-msg" role="status">{s.message}</p>}
    </form>
  );
}

export function TrialButton({ kind = "interesados", label, busyLabel }: { kind?: string; label?: string; busyLabel?: string }) {
  const t = useT();
  const [s, action, busy] = useActionState<ActionState, FormData>(trialAction, {});
  return (
    <form action={action} className="ag-inline">
      <input type="hidden" name="kind" value={kind} />
      <button className="btn acc" type="submit" disabled={busy}>{busy ? busyLabel ?? t("Probando con tus últimas oportunidades…", "Testing on your latest opportunities…") : label ?? t("Probar con las últimas 10 oportunidades", "Test on the last 10 opportunities")}</button>
      {s.error && <p className="error" role="alert">{s.error}</p>}
    </form>
  );
}

export function ImproveButton() {
  const t = useT();
  const [s, action, busy] = useActionState<ActionState>(proposeImprovementsAction, {});
  return (
    <form action={action} className="ag-inline">
      <button className="btn ghost" type="submit" disabled={busy}>{busy ? t("Analizando lo que ha funcionado…", "Analysing what worked…") : t("Buscar mejoras ahora", "Look for improvements now")}</button>
      {s.error && <p className="muted t-13" role="status" style={{ margin: 0 }}>{s.error}</p>}
      {s.ok && <p className="ok-msg" role="status" style={{ margin: 0 }}>{s.message}</p>}
    </form>
  );
}

/** Propuesta del agente: decisión, borrador editable, copiar para enviarlo desde tu correo, o descartar. */
export function RunCard({ id, who, where, decision, draft, action, canSend }: { id: string; who: string; where: string | null; decision: string; draft: string | null; action: string; canSend: boolean }) {
  const t = useT();
  const [text, setText] = useState(draft ?? "");
  const [copied, setCopied] = useState(false);
  const [s, act, busy] = useActionState(decideRunAction, {});
  const LABEL: Record<string, [string, string]> = { pedir_documentos: ["Pedir documentos", "Ask for documents"], no_encaja: ["No encaja", "Not a fit"], proponer_visita: ["Proponer visita", "Propose viewing"], revisar: ["Revisar", "Review"], recordar_propietario: ["Recordatorio al propietario", "Owner reminder"], recordar_administrador: ["Recordatorio al administrador", "Manager reminder"], tras_visita: ["Tras la visita", "After the viewing"], retomar: ["Retomar", "Follow up"] };
  const tone = action === "no_encaja" ? "no" : action === "proponer_visita" ? "ok" : action === "revisar" ? "warn" : "";
  async function copy() { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* el texto sigue seleccionable */ } }
  return (
    <li className="ag-run">
      <div className="ag-run-h"><b>{who}</b>{where && <span className="muted t-13">{where}</span>}<span className={`chip ${tone}`}><i />{t(...(LABEL[action] ?? [action, action]))}</span></div>
      <p className="ag-run-why">{decision}</p>
      {draft != null && <textarea className="ag-draft" value={text} onChange={(e) => setText(e.target.value)} aria-label={t("Borrador del mensaje", "Message draft")} />}
      <form action={act} className="ag-run-actions">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="draft" value={text} />
        {draft != null && canSend && <button className="btn acc sm" type="submit" name="status" value="enviar" disabled={busy || !text.trim()}>{busy ? t("Enviando…", "Sending…") : t("Aprobar y enviar", "Approve and send")}</button>}
        {draft != null && <button type="button" className="btn ghost sm" onClick={copy}>{copied ? t("Copiado", "Copied") : t("Copiar", "Copy")}</button>}
        <button className={`btn ${draft != null && canSend ? "ghost" : "acc"} sm`} type="submit" name="status" value="enviada" disabled={busy}>{draft != null ? t("Ya lo he enviado yo", "I've sent it myself") : t("Hecho", "Done")}</button>
        <button className="btn ghost sm" type="submit" name="status" value="descartada" disabled={busy}>{t("Descartar", "Discard")}</button>
      </form>
      {s.error && <p className="error" role="alert">{s.error}</p>}
    </li>
  );
}

/** Horario de visitas: días, franja, duración de cada visita y máximo por día (para agrupar en jornadas). */
export function VisitSettingsForm({ s, canEdit }: { s: { days: number[]; start_time: string; end_time: string; slot_minutes: number; max_per_day: number }; canEdit: boolean }) {
  const t = useT();
  const [st, action, busy] = useActionState(saveVisitSettingsAction, {});
  const D = [t("L", "M"), t("M", "T"), t("X", "W"), t("J", "T"), t("V", "F"), t("S", "S"), t("D", "S")];
  return (
    <form action={action} className="vs-form">
      <fieldset className="vs-days" disabled={!canEdit}><legend>{t("Días", "Days")}</legend>
        {D.map((l, i) => <label key={i}><input type="checkbox" name="days" value={i + 1} defaultChecked={s.days.includes(i + 1)} /><span>{l}</span></label>)}
      </fieldset>
      <div className="vs-row">
        <label>{t("Desde", "From")}<input className="input" type="time" name="start" defaultValue={s.start_time} disabled={!canEdit} /></label>
        <label>{t("Hasta", "To")}<input className="input" type="time" name="end" defaultValue={s.end_time} disabled={!canEdit} /></label>
        <label>{t("Minutos por visita", "Minutes per viewing")}<input className="input" type="number" name="slot" min={10} max={120} step={5} defaultValue={s.slot_minutes} disabled={!canEdit} /></label>
        <label>{t("Máximo al día", "Max per day")}<input className="input" type="number" name="max" min={1} max={30} defaultValue={s.max_per_day} disabled={!canEdit} /></label>
      </div>
      {canEdit && <button className="btn ghost sm" type="submit" disabled={busy}>{t("Guardar horario", "Save schedule")}</button>}
      {st.error && <p className="error" role="alert">{st.error}</p>}
      {st.ok && <p className="ok-msg" role="status">{st.message}</p>}
    </form>
  );
}

/** Plazo para deshacer y horario de envío del modo autónomo. */
export function SendSettingsForm({ undo, from, to, canEdit }: { undo: number; from: string; to: string; canEdit: boolean }) {
  const t = useT();
  const [s, action, busy] = useActionState(setSendSettingsAction, {});
  return (
    <form action={action} className="ag-send-form">
      <label>{t("Minutos para deshacer (riesgo medio)", "Minutes to undo (medium risk)")}<input className="input" type="number" name="undo" min={0} max={60} defaultValue={undo} disabled={!canEdit} /></label>
      <label>{t("Envía desde", "Sends from")}<input className="input" type="time" name="from" defaultValue={from} disabled={!canEdit} /></label>
      <label>{t("hasta", "until")}<input className="input" type="time" name="to" defaultValue={to} disabled={!canEdit} /></label>
      {canEdit && <button className="btn ghost sm" type="submit" disabled={busy}>{t("Guardar", "Save")}</button>}
      <p className="cv-fine ag-send-hint">{t("Lo de riesgo bajo sale al momento; lo de riesgo alto espera al menos 5 minutos.", "Low-risk actions go out at once; high-risk ones wait at least 5 minutes.")}</p>
      {s.error && <p className="error" role="alert">{s.error}</p>}
      {s.ok && <p className="ok-msg" role="status">{s.message}</p>}
    </form>
  );
}

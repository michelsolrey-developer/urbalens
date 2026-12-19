"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/i18n/client";
import { Modal } from "@/components/panel/Modal";
import { saveRuleAction } from "@/app/panel/rules-actions";
import type { ActionState } from "@/app/panel/actions";
import { MODE_HINT, MODE_LABEL, RISK_LABEL, RISKS, modeFor, type Mode, type Risk, type RuleRowView, type Scope } from "@/lib/agency/decision-core";

export type Block = { scope: Scope; title: [string, string]; enabled: boolean | null; rows: RuleRowView[] };
type Filter = "todas" | "gestor" | "asistente" | "agentes";

/** Honestidad: el Gestor IA y el Asistente aún no actúan solos (llega en el paso 7). Las reglas ya se guardan y deciden qué te llega. */
const NOTE: Partial<Record<Scope, [string, string]>> = {
  gestor: ["El Gestor IA empezará a actuar solo muy pronto. Mientras tanto, todo lo que prepara te llega como propuesta, y estas reglas ya deciden qué va a «Te necesita».", "The AI manager will start acting on its own very soon. Until then, everything it prepares reaches you as a proposal, and these rules already decide what goes to «Needs you»."],
  asistente: ["Hoy el Asistente te propone cada acción en el chat y la confirmas tú. «Sola» se aplicará cuando pueda actuar sin esperar.", "Today the Assistant proposes each action in the chat and you confirm it. «On its own» will apply once it can act without waiting."],
};
const fmtEur = (n: number, en: boolean) => new Intl.NumberFormat(en ? "en-GB" : "es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

/** Ajustes › Reglas: un bloque por IA y una fila por acción. Editar abre un modal; solo administradores. */
export function RulesBoard({ blocks, canEdit }: { blocks: Block[]; canEdit: boolean }) {
  const t = useT();
  const en = useLang() === "en";
  const L = (p: [string, string]) => (en ? p[1] : p[0]);
  const [filter, setFilter] = useState<Filter>("todas");
  const [editing, setEditing] = useState<RuleRowView | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const all = blocks.flatMap((b) => b.rows);
  const count = (m: Mode) => all.filter((r) => r.mode === m).length;
  const promote = all.filter((r) => r.promote).length;
  const shown = blocks.filter((b) => filter === "todas" || (filter === "agentes" ? b.enabled !== null : b.scope === filter));
  const FILTERS: [Filter, string][] = [["todas", t("Todas", "All")], ["gestor", t("Gestor IA", "AI manager")], ["asistente", t("Asistente", "Assistant")], ["agentes", t("Agentes", "Agents")]];

  return (
    <div className="rl">
      <section className="rl-sum" aria-label={t("Resumen", "Summary")}>
        <p>{t("Lo que lleva candado nunca va solo: es el suelo fijo de Urbalens (temas legales, borrar, datos personales y gastar por encima de tu umbral). Cada propuesta que apruebas tal cual cuenta: con 49 de 50, la acción se gana ir sola.", "Locked items never run on their own: that's Urbalens' fixed floor (legal matters, deleting, personal data and spending above your threshold). Every proposal you approve unchanged counts: at 49 of 50, the action earns running on its own.")}</p>
        <dl className="rl-counts">
          <div><dt>{L(MODE_LABEL.sola)}</dt><dd>{count("sola")}</dd></div>
          <div><dt>{L(MODE_LABEL.propuesta)}</dt><dd>{count("propuesta")}</dd></div>
          <div><dt>{L(MODE_LABEL.persona)}</dt><dd>{count("persona")}</dd></div>
        </dl>
        {promote > 0 && <p className="rl-earned">{promote === 1 ? t("Una acción se ha ganado pasar a automático: la tienes marcada abajo.", "One action has earned going automatic: it's marked below.") : t(`${promote} acciones se han ganado pasar a automático: las tienes marcadas abajo.`, `${promote} actions have earned going automatic: they're marked below.`)}</p>}
        {!canEdit && <p className="rl-ro">{t("Solo quien administra la agencia puede cambiar las reglas. Tú puedes verlas.", "Only agency admins can change the rules. You can view them.")}</p>}
      </section>

      <div className="sp-filter rl-filter" role="group" aria-label={t("Filtrar por IA", "Filter by AI")}>
        {FILTERS.map(([k, label]) => <button key={k} type="button" className={filter === k ? "on" : ""} aria-pressed={filter === k} onClick={() => setFilter(k)}>{label}</button>)}
      </div>

      {notice && <p className="ok-msg" role="status">{notice}</p>}

      {shown.map((b) => (
        <section key={b.scope} className="dcard rl-block" aria-labelledby={`rl-${b.scope}`}>
          <header className="rl-head">
            <h2 id={`rl-${b.scope}`}>{L(b.title)}</h2>
            {b.enabled === false && <span className="chip">{t("Pausado", "Paused")}</span>}
          </header>
          {NOTE[b.scope] && <p className="rl-note">{L(NOTE[b.scope]!)}</p>}
          {b.rows.length === 0 ? <p className="cv-muted">{t("Este agente aún no tiene acciones que decidir.", "This agent has no actions to decide yet.")}</p> : (
            <ul className="rl-rows">
              {b.rows.map((r) => <RuleRow key={r.key} r={r} canEdit={canEdit} onEdit={() => { setNotice(null); setEditing(r); }} onDone={setNotice} />)}
            </ul>
          )}
        </section>
      ))}

      {editing && <RuleModal r={editing} title={L(blocks.find((b) => b.scope === editing.scope)!.title)} onClose={() => setEditing(null)} onDone={(s) => { setEditing(null); setNotice(s.message ?? null); }} />}
    </div>
  );
}

function limitsText(r: RuleRowView, en: boolean, t: (es: string, en: string) => string) {
  const out: string[] = [];
  if (r.limits.includes("importe") && r.values.max_eur != null) out.push(r.owner ? t(`Por encima de ${fmtEur(r.values.max_eur, en)} decide el propietario`, `Above ${fmtEur(r.values.max_eur, en)} the owner decides`) : t(`Hasta ${fmtEur(r.values.max_eur, en)}`, `Up to ${fmtEur(r.values.max_eur, en)}`));
  if (r.limits.includes("horario") && r.values.from && r.values.to) out.push(t(`De ${r.values.from} a ${r.values.to}`, `${r.values.from} to ${r.values.to}`));
  return out.join(" · ");
}

function RuleRow({ r, canEdit, onEdit, onDone }: { r: RuleRowView; canEdit: boolean; onEdit: () => void; onDone: (m: string | null) => void }) {
  const t = useT();
  const en = useLang() === "en";
  const L = (p: [string, string]) => (en ? p[1] : p[0]);
  const limits = limitsText(r, en, t);
  return (
    <li className={`rl-row${r.promote || r.demote ? " flag" : ""}`}>
      <div className="rl-main">
        <span className="rl-name">{r.floor && <LockIcon />}{L(r.label)}</span>
        {(limits || r.floor) && <span className="rl-sub">{r.floor ? L(r.floor) : limits}{r.floor && limits ? ` · ${limits}` : ""}</span>}
      </div>
      <span className="rl-meta">
        <span className={`rl-risk ${r.risk}`}><span className="sr-only">{t("Riesgo", "Risk")}: </span>{L(RISK_LABEL[r.risk])}</span>
        <span className={`rl-mode ${r.mode}`}><span className="sr-only">{t("Modo", "Mode")}: </span>{L(MODE_LABEL[r.mode])}</span>
        <span className="rl-stats">{r.stats.n ? t(`${r.stats.ok} de ${r.stats.n} tal cual`, `${r.stats.ok} of ${r.stats.n} as proposed`) : t("Sin propuestas aún", "No proposals yet")}</span>
      </span>
      <span className="rl-act">{canEdit && <button type="button" className="btn ghost sm" onClick={onEdit} aria-label={t(`Editar «${L(r.label)}»`, `Edit «${L(r.label)}»`)}>{t("Editar", "Edit")}</button>}</span>
      {r.promote && <QuickChange r={r} to="sola" canEdit={canEdit} onDone={onDone} text={t(`Se ha ganado ir sola: ${r.stats.ok} de ${r.stats.n} propuestas aprobadas sin cambios.`, `It has earned running on its own: ${r.stats.ok} of ${r.stats.n} proposals approved unchanged.`)} label={t("Pasar a automático", "Go automatic")} />}
      {r.demote && <QuickChange r={r} to="propuesta" canEdit={canEdit} onDone={onDone} text={t("Se han corregido o deshecho varias de sus últimas acciones. Conviene volver a propuesta.", "Several of its recent actions were corrected or undone. Best to go back to proposal.")} label={t("Volver a propuesta", "Back to proposal")} />}
    </li>
  );
}

function QuickChange({ r, to, text, label, canEdit, onDone }: { r: RuleRowView; to: Mode; text: string; label: string; canEdit: boolean; onDone: (m: string | null) => void }) {
  const t = useT();
  const [state, action, busy] = useActionState<ActionState, FormData>(saveRuleAction, {});
  const last = useRef<ActionState | null>(null);
  useEffect(() => { if (state !== last.current && state.ok) { last.current = state; onDone(state.message ?? null); } }, [state, onDone]);
  return (
    <form action={action} className={`rl-quick ${to}`}>
      <input type="hidden" name="scope" value={r.scope} />
      <input type="hidden" name="action" value={r.key} />
      <input type="hidden" name="mode" value={to} />
      <p>{text}</p>
      {canEdit && <button type="submit" className="btn sm" disabled={busy}>{busy ? t("Guardando…", "Saving…") : label}</button>}
      {state.error && <p className="error" role="alert">{state.error}</p>}
    </form>
  );
}

function RuleModal({ r, title, onClose, onDone }: { r: RuleRowView; title: string; onClose: () => void; onDone: (s: ActionState) => void }) {
  const t = useT();
  const en = useLang() === "en";
  const L = (p: [string, string]) => (en ? p[1] : p[0]);
  const [state, action, busy] = useActionState<ActionState, FormData>(saveRuleAction, {});
  const [risk, setRisk] = useState<Risk>(r.risk);
  const [mode, setMode] = useState<Mode>(r.mode);
  const last = useRef<ActionState | null>(null);
  useEffect(() => { if (state !== last.current && state.ok) { last.current = state; onDone(state); } }, [state, onDone]);
  // Al cambiar el riesgo, el modo sigue al riesgo (si ese modo está disponible); luego se puede ajustar a mano.
  const pickRisk = (x: Risk) => { setRisk(x); const m = modeFor(x); if (r.modes.includes(m)) setMode(m); };

  return (
    <Modal open onClose={onClose} title={L(r.label)} description={title}>
      <form action={action} className="sp-form rl-form">
        <input type="hidden" name="scope" value={r.scope} />
        <input type="hidden" name="action" value={r.key} />
        <fieldset>
          <legend>{t("Qué hace la IA", "What the AI does")}</legend>
          <div className="sp-seg rl-seg">
            {r.modes.map((m) => (
              <label key={m} className={mode === m ? "on" : ""}><input type="radio" name="mode" value={m} checked={mode === m} onChange={() => setMode(m)} />{L(MODE_LABEL[m])}</label>
            ))}
          </div>
          <p className="cv-fine sp-hint">{L(MODE_HINT[mode])}</p>
          {r.floor && <p className="rl-lock"><LockIcon />{L(r.floor)}</p>}
        </fieldset>
        <fieldset>
          <legend>{t("Riesgo", "Risk")} <span className="muted">· {t(`Urbalens propone: ${L(RISK_LABEL[r.defaultRisk]).toLowerCase()}`, `Urbalens suggests: ${L(RISK_LABEL[r.defaultRisk]).toLowerCase()}`)}</span></legend>
          <div className="sp-seg rl-seg">
            {RISKS.map((x) => (
              <label key={x} className={risk === x ? "on" : ""}><input type="radio" name="risk" value={x} checked={risk === x} onChange={() => pickRisk(x)} />{L(RISK_LABEL[x])}</label>
            ))}
          </div>
        </fieldset>
        {r.limits.includes("importe") && (
          <label className="field">{r.owner ? t("Umbral del propietario (€)", "Owner threshold (€)") : t("Importe máximo (€)", "Maximum amount (€)")}
            <input className="input" name="max_eur" inputMode="numeric" pattern="[0-9 .,€]*" maxLength={12} defaultValue={r.values.max_eur ?? ""} placeholder={t("Sin límite", "No limit")} />
            <span className="cv-fine">{r.owner ? t("Por encima, decide el propietario y se avisa al gestor. Es el mismo umbral que el de las incidencias.", "Above it, the owner decides and the manager is told. It's the same threshold as for incidents.") : t("Por encima de este importe, lo decide una persona.", "Above this amount, a person decides.")}</span>
          </label>
        )}
        {r.limits.includes("horario") && (
          <fieldset>
            <legend>{t("Horario en que puede actuar sola", "Hours it may act on its own")} <span className="muted">· {t("opcional", "optional")}</span></legend>
            <div className="sp-2">
              <label className="field">{t("Desde", "From")}<input className="input" type="time" name="from" defaultValue={r.values.from ?? ""} /></label>
              <label className="field">{t("Hasta", "To")}<input className="input" type="time" name="to" defaultValue={r.values.to ?? ""} /></label>
            </div>
            <p className="cv-fine sp-hint">{t("Fuera de este horario la deja preparada para que la vea una persona.", "Outside these hours it leaves it ready for a person to check.")}</p>
          </fieldset>
        )}
        {state.error && <p className="error" role="alert">{state.error}</p>}
        <div className="md-foot sp-foot">
          {r.custom && <span className="sp-foot-left"><button type="submit" name="defecto" value="1" className="btn ghost" disabled={busy} formNoValidate>{t("Volver a lo que propone Urbalens", "Back to Urbalens' default")}</button></span>}
          <button type="button" className="btn ghost" onClick={onClose}>{t("Cancelar", "Cancel")}</button>
          <button type="submit" className="btn acc" disabled={busy}>{busy ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
        </div>
      </form>
    </Modal>
  );
}

function LockIcon() {
  return <svg className="rl-lockic" viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><rect x="5" y="10.5" width="14" height="9.5" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>;
}

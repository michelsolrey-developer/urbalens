import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { canManage, requireMembership } from "@/lib/agency/service";
import { agentState, getAgent, listRuns, listSuggestions, listVersions, type Run } from "@/lib/agency/agents";
import { ACTIONS, type Autonomy, type Rules } from "@/lib/agency/agents-core";
import { canSend, listConnections } from "@/lib/agency/connections";
import { ImproveButton, InstructionsForm, RunCard, SendSettingsForm, TrialButton, VisitSettingsForm } from "@/components/panel/AgentForms";
import { getVisitSettings } from "@/lib/agency/visits";
import { cancelScheduledAction, decideSuggestionAction, restoreVersionAction, setAutonomousAction, setAutonomyAction, toggleAgentAction } from "@/app/panel/agent-actions";
import { getLang } from "@/i18n/server";
import { locale, makeT, type T } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Lead qualification" : "Cualificación de interesados", robots: { index: false } };
}

const Lock = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;
const DAYS: Record<string, string> = { lunes: "L", martes: "M", miercoles: "X", jueves: "J", viernes: "V", sabado: "S", domingo: "D" };

function Understood({ r, t }: { r: Rules; t: T }) {
  const rows: [string, string | null][] = [
    [t("Idioma", "Language"), r.language === "del_interesado" ? t("El del interesado", "The enquirer's") : r.language === "espanol" ? t("Español", "Spanish") : null],
    [t("Tono", "Tone"), r.tone ?? null],
    [t("Documentos", "Documents"), r.documents?.join(" · ") || null],
    [t("Autónomos", "Self-employed"), r.selfEmployedDocuments?.join(" · ") || null],
    [t("Cumple si", "Fits if"), r.incomeMultiple ? t(`Ingresos de los firmantes ≥ ${String(r.incomeMultiple).replace(".", ",")} × la renta`, `Signers' income ≥ ${r.incomeMultiple} × rent`) : null],
    [t("Si no cumple", "If not a fit"), r.ifNotFit ?? null],
    [t("Prioridad", "Priority"), r.priority ?? null],
    [t("Visitas", "Viewings"), r.visitDays?.length ? `${r.visitDays.map((d) => DAYS[d]).join(" ")}${r.visitHours ? ` · ${r.visitHours}` : ""}` : r.visitHours ?? null],
    ...((r.exceptions ?? []).map((e) => [e.property, e.rule] as [string, string])),
    ...((r.other ?? []).map((o) => [t("Además", "Also"), o] as [string, string])),
  ];
  const shown = rows.filter(([, v]) => v);
  return shown.length
    ? <ul className="ag-rules">{shown.map(([k, v], i) => <li key={i}><span className="k">{k}</span><span>{v}</span></li>)}</ul>
    : <p className="muted t-14" style={{ margin: 0 }}>{t("Guarda las instrucciones para ver aquí lo que aplicará el agente.", "Save the instructions to see here what the agent will apply.")}</p>;
}

function Runs({ runs, t, lang, send }: { runs: Run[]; t: T; lang: string; send: boolean }) {
  return <ul className="ag-runs">{runs.map((r) => <RunCard key={r.id} id={r.id} who={r.agency_contacts?.full_name ?? t("Interesado", "Enquirer")} where={[r.agency_assets?.title || r.agency_assets?.address, new Date(r.created_at).toLocaleString(locale(lang as "es"), { dateStyle: "short", timeStyle: "short" })].filter(Boolean).join(" · ")} decision={r.decision} draft={r.draft} action={r.action} canSend={send} />)}</ul>;
}

export default async function LeadAgentPage({ searchParams }: { searchParams: Promise<{ v?: string }> }) {
  const m = await requireMembership("/panel/agentes/interesados");
  const lang = await getLang();
  const t = makeT(lang);
  const v = (await searchParams).v ?? "config";
  const [agent, pending, trialRuns, done, versions, conns, suggestions, visit, state, scheduled] = await Promise.all([
    getAgent(m.agency.id, "interesados"),
    listRuns(m.agency.id, ["propuesta"], 30, "interesados"),
    v === "ensayo" ? listRuns(m.agency.id, ["ensayo"], 10, "interesados") : Promise.resolve([]),
    v === "historial" ? listRuns(m.agency.id, ["enviada", "descartada"], 30, "interesados") : Promise.resolve([]),
    v === "historial" ? listVersions(m.agency.id, "interesados") : Promise.resolve([]),
    listConnections(m.agency.id),
    listSuggestions(m.agency.id),
    getVisitSettings(m.agency.id),
    agentState(m.agency.id),
    listRuns(m.agency.id, ["programada"], 50, "interesados"),
  ]);
  const admin = canManage(m);
  const inbox = conns.find((c) => c.status === "activa");
  const send = conns.some(canSend);
  const TABS: [string, string][] = [["config", t("Configurar", "Configure")], ...(scheduled.length ? [["programados", t(`Programados (${scheduled.length})`, `Scheduled (${scheduled.length})`)] as [string, string]] : []), ["propuestas", t(`Por aprobar${pending.length ? ` (${pending.length})` : ""}`, `To approve${pending.length ? ` (${pending.length})` : ""}`)], ["ensayo", t("Ensayo", "Trial")], ["mejoras", t(`Mejoras${suggestions.filter((x) => x.status === "pendiente").length ? ` (${suggestions.filter((x) => x.status === "pendiente").length})` : ""}`, `Improvements${suggestions.filter((x) => x.status === "pendiente").length ? ` (${suggestions.filter((x) => x.status === "pendiente").length})` : ""}`)], ["historial", t("Historial", "History")]];
  const W: Record<Autonomy, string> = { borrador: t("Solo borrador", "Draft only"), aprobacion: t("Con tu aprobación", "With your approval"), automatico: t("Automático", "Automatic") };
  return (
    <PanelShell m={m} current="/panel/agentes" title={t("Cualificación de interesados", "Lead qualification")} sub={t("Lee a los interesados, prepara la respuesta, pide los documentos y los ordena según tus criterios.", "Reads enquiries, drafts the reply, asks for documents and ranks them by your criteria.")}
      actions={admin ? <form action={toggleAgentAction}><input type="hidden" name="on" value={agent.enabled ? "0" : "1"} /><button className={`btn ${agent.enabled ? "ghost" : "acc"}`} type="submit">{agent.enabled ? t("Pausar el agente", "Pause agent") : t("Activar el agente", "Activate agent")}</button></form> : undefined}>
      <div className="ag">
        <p className="ag-status"><span className={`ag-state${agent.enabled ? " on" : ""}`}><i />{agent.enabled ? t("Activo: prepara una propuesta por cada interesado nuevo", "Active: drafts a proposal for each new enquirer") : t("Sin activar", "Not active")}</span>
          <span className="muted t-13">{inbox ? t(`Lee ${inbox.account_email}`, `Reads ${inbox.account_email}`) : <>{t("Sin correo conectado.", "No email connected.")} <Link href="/panel/ajustes/correo">{t("Conectar", "Connect")}</Link></>}</span></p>
        <section className={`ag-auto-card${agent.autonomous ? " on" : ""}`}>
          <div className="ag-auto-top">
            <div>
              <h2>{t("Modo autónomo", "Autonomous mode")}{agent.autonomous && <span className="chip ok" style={{ marginLeft: 10 }}><i />{state.paused ? t("Parado", "Stopped") : t("Activo", "On")}</span>}</h2>
              <p>{t("El agente responde, pide documentos, valora la solvencia, propone visita con el enlace de reserva y dice «no encaja» sin esperar a nadie. Lo que no tiene claro, o quien pide no ser contactado, sigue yendo a una persona. Puedes pararlo en cualquier momento con «Parar agentes», arriba.", "The agent replies, asks for documents, checks solvency, proposes a viewing with the booking link and says «not a fit» without waiting. Anything unclear, or anyone asking not to be contacted, still goes to a person. Stop it any time with «Stop agents» at the top.")}</p>
            </div>
            {admin && <form action={setAutonomousAction}><input type="hidden" name="on" value={agent.autonomous ? "0" : "1"} /><button className={`btn ${agent.autonomous ? "ghost" : "acc"}`} type="submit" disabled={!send && !agent.autonomous} title={!send ? t("Conecta el correo con permiso para enviar", "Connect email with permission to send") : undefined}>{agent.autonomous ? t("Desactivar el modo autónomo", "Turn off autonomous mode") : t("Activar el modo autónomo", "Turn on autonomous mode")}</button></form>}
          </div>
          <SendSettingsForm undo={agent.undo_minutes} from={agent.send_from} to={agent.send_to} canEdit={admin} />
          {!send && <p className="muted t-13" style={{ margin: 0 }}>{t("Para activarlo, conecta el correo de la agencia con permiso para enviar.", "To turn it on, connect the agency email with permission to send.")} <Link href="/panel/ajustes/correo">{t("Correo de la agencia", "Agency email")}</Link></p>}
        </section>
        <nav className="ag-tabs" aria-label={t("Secciones del agente", "Agent sections")}>{TABS.map(([k, l]) => <Link key={k} href={`/panel/agentes/interesados?v=${k}`} className={k === v ? "on" : undefined} aria-current={k === v ? "page" : undefined}>{l}</Link>)}</nav>

        {v === "config" && (
          <div className="ag-cfg">
            <div>
              <section className="ag-box">
                <h2>{t("Qué hace", "What it does")}</h2>
                <p className="ag-help">{t("Escríbelo como se lo explicarías a una persona nueva en la agencia. Ya viene con un texto de partida.", "Write it as you'd explain it to a new person at the agency. It comes with a starter text.")}</p>
                <InstructionsForm initial={agent.instructions} canEdit={admin} updated={agent.updated_at ? t(`Versión ${agent.version} · ${new Date(agent.updated_at).toLocaleDateString(locale(lang))}`, `Version ${agent.version} · ${new Date(agent.updated_at).toLocaleDateString(locale(lang))}`) : null} />
              </section>
              <section className="ag-box">
                <h2>{t("Qué hace solo y qué te pregunta", "What it does alone and what it asks")}</h2>
                <p className="ag-help">{send ? t("«Automático» envía la respuesta desde tu correo en cuanto llega el interesado. «Con tu aprobación» la deja en «Por aprobar».", "«Automatic» sends the reply from your email as soon as the enquiry arrives. «With your approval» leaves it in «To approve».") : <>{t("Para que el agente envíe desde tu correo, vuelve a conectarlo con permiso para enviar. Mientras tanto, «automático» deja el mensaje listo para copiar.", "For the agent to send from your email, reconnect it with permission to send. Until then, «automatic» leaves the message ready to copy.")} <Link href="/panel/ajustes/correo">{t("Correo de la agencia", "Agency email")}</Link></>}</p>
                {agent.autonomous && <p className="ok-msg" style={{ marginTop: 0 }}>{t("Con el modo autónomo activado, todas estas acciones son automáticas.", "With autonomous mode on, all these actions are automatic.")}</p>}
                <table className="ag-auto"><tbody>{ACTIONS.map((a) => (
                  <tr key={a.key}><td>{t(...a.label)}</td><td style={{ textAlign: "right" }}>
                    <form action={setAutonomyAction} className="ag-seg" role="group" aria-label={t(...a.label)}>
                      <input type="hidden" name="action" value={a.key} />
                      {(["borrador", "aprobacion", "automatico"] as Autonomy[]).map((x) => <button key={x} type="submit" name="value" value={x} className={agent.autonomy[a.key] === x ? "on" : undefined} aria-pressed={agent.autonomy[a.key] === x} disabled={!admin}>{W[x]}</button>)}
                    </form>
                  </td></tr>
                ))}</tbody></table>
              </section>
            </div>
            <div>
              <section className="ag-box">
                <h2>{t("Lo que ha entendido", "What it understood")}</h2>
                <p className="ag-help">{t("Revisa que coincide con lo que quieres. Esto es lo que aplicará el agente.", "Check it matches what you want. This is what the agent will apply.")}</p>
                <Understood r={agent.rules} t={t} />
              </section>
              <section className="ag-box">
                <h2>{t("Horario de visitas", "Viewing schedule")}</h2>
                <p className="ag-help">{t("Cuando el interesado cumple, el agente le envía un enlace para que elija la hora. Se ofrecen primero los días que ya tienen visitas a ese piso, para agrupar las visitas en jornadas.", "When an enquirer fits, the agent sends a link to pick a time. Days that already have viewings for that flat come first, to group viewings into days.")}</p>
                <VisitSettingsForm s={visit} canEdit={admin} />
              </section>
              <section className="ag-box">
                <h2>{t("Límites que no se pueden cambiar", "Limits that can't be changed")}</h2>
                <ul className="ag-lock">
                  <li><Lock />{t("Nunca filtra por origen, nacionalidad, sexo, edad, religión o discapacidad (Ley 15/2022).", "Never filters by origin, nationality, sex, age, religion or disability.")}</li>
                  <li><Lock />{t("Solo pide los documentos necesarios para valorar la solvencia.", "Only asks for the documents needed to assess solvency.")}</li>
                  <li><Lock />{t("No envía nada que hayas marcado como «con tu aprobación».", "Doesn't send anything you've marked «with your approval».")}</li>
                  <li><Lock />{t("Cada acción queda en el historial, con su motivo.", "Every action is logged with its reason.")}</li>
                </ul>
              </section>
              {admin && <div className="ag-actions"><Link className="btn acc" href="/panel/agentes/interesados?v=ensayo">{t("Probar antes de activar", "Test before activating")}</Link></div>}
            </div>
          </div>
        )}

        {v === "programados" && (
          <ul className="ag-runs">{scheduled.map((r) => (
            <li key={r.id} className="ag-run">
              <div className="ag-run-h"><b>{r.agency_contacts?.full_name ?? t("Interesado", "Enquirer")}</b><span className="muted t-13">{r.agency_assets?.title || r.agency_assets?.address}</span><span className="chip"><i />{t("Sale", "Sends")} {r.scheduled_send_at ? new Date(r.scheduled_send_at).toLocaleString(locale(lang), { dateStyle: "short", timeStyle: "short" }) : ""}</span></div>
              <p className="ag-run-why">{r.decision}</p>
              {r.draft && <details><summary>{t("Ver el mensaje", "See the message")}</summary><p className="ag-draft-ro">{r.draft}</p></details>}
              <form action={cancelScheduledAction} className="ag-run-actions"><input type="hidden" name="id" value={r.id} /><button className="btn ghost sm" type="submit">{t("Cancelar envío", "Cancel send")}</button></form>
            </li>
          ))}</ul>
        )}

        {v === "propuestas" && (pending.length ? <Runs runs={pending} t={t} lang={lang} send={send} /> : <p className="ag-note">{agent.enabled ? t("Nada pendiente. Cuando llegue un interesado nuevo, aquí tendrás su respuesta preparada.", "Nothing pending. When a new enquirer arrives, their reply will be ready here.") : t("Activa el agente para que prepare una propuesta por cada interesado nuevo.", "Activate the agent so it drafts a proposal for each new enquirer.")}</p>)}

        {v === "ensayo" && (
          <>
            <p className="ag-help" style={{ marginTop: 0 }}>{t("Cómo habría tratado el agente tus últimas oportunidades con las instrucciones actuales. No se envía nada.", "How the agent would have handled your latest opportunities with the current instructions. Nothing is sent.")}</p>
            {admin && <TrialButton />}
            {!!trialRuns.length && (<>
              <div className="ag-verdict">{t(`Habría respondido a ${trialRuns.filter((r) => r.action !== "revisar").length} de ${trialRuns.length} sin ayuda.`, `It would have replied to ${trialRuns.filter((r) => r.action !== "revisar").length} of ${trialRuns.length} on its own.`)} <span className="muted">{t("Las demás necesitan que mires por qué inmueble preguntan.", "The rest need you to check which property they're asking about.")}</span></div>
              <ul className="ag-runs">{trialRuns.map((r) => (
                <li key={r.id} className="ag-run"><div className="ag-run-h"><b>{r.agency_contacts?.full_name ?? t("Interesado", "Enquirer")}</b><span className="muted t-13">{r.agency_assets?.title || r.agency_assets?.address || t("Sin inmueble identificado", "No property identified")}</span></div><p className="ag-run-why">{r.decision}</p>{r.draft && <details><summary>{t("Ver la respuesta que habría preparado", "See the reply it would have drafted")}</summary><p className="ag-draft-ro">{r.draft}</p></details>}</li>
              ))}</ul>
            </>)}
          </>
        )}

        {v === "mejoras" && (
          <section className="ag-box" style={{ maxWidth: 760 }}>
            <h2>{t("Mejoras que propone el agente", "Improvements the agent suggests")}</h2>
            <p className="ag-help">{t("Salen de lo que ha funcionado en tu agencia: los cambios que haces a sus borradores, los documentos que faltan a menudo y los interesados que avanzan. Nada cambia sin tu visto bueno; cada mejora aceptada crea una versión nueva.", "They come from what has worked at your agency: the edits you make to its drafts, documents that are often missing and enquirers who move forward. Nothing changes without your approval; each accepted improvement creates a new version.")}</p>
            {admin && <ImproveButton />}
            {suggestions.length ? <ul className="ag-learn">{suggestions.map((x) => (
              <li key={x.id}><b>{x.title}</b><p>{x.evidence}</p><p className="ag-learn-ins">«{x.instruction}»</p>
                {x.status === "bloqueada" ? <p className="ag-learn-blocked">{t("Bloqueada", "Blocked")}: {x.blocked_reason}</p>
                  : admin && <form action={decideSuggestionAction} className="row"><input type="hidden" name="id" value={x.id} /><button className="btn acc sm" type="submit" name="accept" value="1">{t("Añadir a las instrucciones", "Add to the instructions")}</button><button className="btn ghost sm" type="submit" name="accept" value="0">{t("Descartar", "Discard")}</button></form>}
              </li>
            ))}</ul> : <p className="muted t-14" style={{ margin: 0 }}>{t("Todavía no hay mejoras. El agente las propone una vez por semana cuando tiene al menos 5 propuestas decididas.", "No improvements yet. The agent suggests them once a week when it has at least 5 decided proposals.")}</p>}
          </section>
        )}

        {v === "historial" && (
          <div className="ag-cfg">
            <section className="ag-box">
              <h2>{t("Lo que ha hecho", "What it did")}</h2>
              {done.length ? <ul className="ag-log">{done.map((r) => <li key={r.id}><time>{new Date(r.decided_at ?? r.created_at).toLocaleDateString(locale(lang))}</time><span>{r.status === "enviada" ? t("Enviado", "Sent") : t("Descartado", "Discarded")} · {r.agency_contacts?.full_name ?? ""}<small>{r.decision} · v{r.agent_version}</small></span></li>)}</ul> : <p className="muted t-14" style={{ margin: 0 }}>{t("Aún no hay acciones.", "No actions yet.")}</p>}
            </section>
            <section className="ag-box">
              <h2>{t("Versiones", "Versions")}</h2>
              {versions.length ? <table className="ag-ver"><tbody>{versions.map((x, i) => (
                <tr key={x.version}><td><b>v{x.version}{i === 0 ? t(" · actual", " · current") : ""}</b><small>{new Date(x.created_at).toLocaleDateString(locale(lang))} · {x.note}</small></td><td style={{ textAlign: "right" }}>{i > 0 && admin && <form action={restoreVersionAction}><input type="hidden" name="version" value={x.version} /><button className="btn ghost sm" type="submit">{t("Volver a esta", "Restore")}</button></form>}</td></tr>
              ))}</tbody></table> : <p className="muted t-14" style={{ margin: 0 }}>{t("Cada cambio en las instrucciones o en la autonomía crea una versión.", "Each change to the instructions or autonomy creates a version.")}</p>}
            </section>
          </div>
        )}
      </div>
    </PanelShell>
  );
}

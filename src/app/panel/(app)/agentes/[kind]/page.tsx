import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { canManage, requireMembership } from "@/lib/agency/service";
import { getAgent, listRuns, listVersions, type Run } from "@/lib/agency/agents";
import { captPolicy } from "@/lib/agency/captacion-core";
import { CATALOG, actionsFor, followPolicy, reminderPolicy, type AgentKind, type Autonomy, type Rules } from "@/lib/agency/agents-core";
import { canSend, listConnections } from "@/lib/agency/connections";
import { InstructionsForm, RunCard, TrialButton } from "@/components/panel/AgentForms";
import { cancelScheduledAction, restoreVersionAction, setAutonomyAction, toggleAgentAction } from "@/app/panel/agent-actions";
import { getLang } from "@/i18n/server";
import { locale, makeT, type T } from "@/i18n/core";

export const dynamic = "force-dynamic";

/** Agentes que se configuran con esta página (el de interesados tiene la suya). */
const KINDS = ["documentacion", "anuncios", "seguimiento", "captacion"] as const;
type Kind = (typeof KINDS)[number];
const isKind = (k: string): k is Kind => (KINDS as readonly string[]).includes(k);

export async function generateMetadata({ params }: { params: Promise<{ kind: string }> }): Promise<Metadata> {
  const { kind } = await params;
  const c = CATALOG.find((x) => x.kind === kind);
  return { title: c ? ((await getLang()) === "en" ? c.name[1] : c.name[0]) : "Agentes", robots: { index: false } };
}

const Lock = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>;

/** Lo que el agente aplicará, con los valores por defecto a la vista cuando las instrucciones no dicen nada. */
function understood(kind: Kind, r: Rules, t: T): [string, string | null][] {
  const also = (r.other ?? []).map((o) => [t("Además", "Also"), o] as [string, string]);
  if (kind === "documentacion") {
    const p = reminderPolicy(r);
    return [
      [t("Cuándo", "When"), t(`Cada ${p.every} días desde el último envío`, `Every ${p.every} days since the last one`)],
      [t("Como mucho", "At most"), t(`${p.max} recordatorios por persona e inmueble`, `${p.max} reminders per person and property`)],
      [t("Tono", "Tone"), r.tone ?? null],
      [t("Firma", "Signature"), r.signature ?? null],
      ...also,
    ];
  }
  if (kind === "seguimiento") {
    const p = followPolicy(r);
    return [
      [t("Tras la visita", "After a viewing"), t(`A las ${p.afterVisitHours} h`, `After ${p.afterVisitHours} h`)],
      [t("Sin respuesta", "No reply"), t(`Retoma a los ${p.staleDays} días`, `Follows up after ${p.staleDays} days`)],
      [t("Como mucho", "At most"), t(`${p.max} seguimientos por interesado`, `${p.max} follow-ups per enquirer`)],
      [t("Idioma", "Language"), r.language === "espanol" ? t("Español", "Spanish") : t("El del interesado", "The enquirer's")],
      [t("Tono", "Tone"), r.tone ?? null],
      ...also,
    ];
  }
  if (kind === "captacion") {
    const p = captPolicy(r);
    return [
      [t("Propuesta sin respuesta", "Unanswered proposal"), t(`Escribe a los ${p.proposalDays} días`, `Writes after ${p.proposalDays} days`)],
      [t("Propietario parado", "Stalled owner"), t(`Retoma a los ${p.staleDays} días sin noticias`, `Follows up after ${p.staleDays} quiet days`)],
      [t("Como mucho", "At most"), t(`${p.max} seguimientos por propietario`, `${p.max} follow-ups per owner`)],
      [t("Fin de contrato", "Contract end"), t(`Avisa ${p.contractDays} días antes`, `Flags ${p.contractDays} days before`)],
      [t("Tono", "Tone"), r.tone ?? null],
      [t("Firma", "Signature"), r.signature ?? null],
      ...also,
    ];
  }
  return [
    [t("Tono", "Tone"), r.tone ?? null],
    [t("Longitud", "Length"), r.words ? t(`Unas ${r.words} palabras`, `About ${r.words} words`) : null],
    [t("Mencionar", "Mention"), r.mustMention?.join(" · ") || null],
    [t("Evitar", "Avoid"), r.avoid?.join(" · ") || null],
    ...also,
  ];
}

const LOCKS: Record<Kind, [string, string][]> = {
  captacion: [
    ["Nunca envía solo: cada mensaje a un propietario lo aprueba una persona.", "Never sends on its own: a person approves every message to an owner."],
    ["Solo escribe a propietarios con los que ya hay relación: lo pidieron, recibieron una propuesta o tienen un contrato con la agencia.", "Only writes to owners you already deal with: they asked, got a proposal or have a contract with you."],
    ["Nunca escribe a quien pidió no ser contactado y no pasa del número de seguimientos que digas.", "Never writes to anyone who asked not to be contacted, and never goes over your follow-up limit."],
    ["No inventa precios ni valoraciones, ni da consejos legales.", "Doesn't invent prices or valuations, or give legal advice."],
  ],
  documentacion: [
    ["Solo recuerda a quien ya tiene su enlace de subida y solo lo que falta del expediente.", "Only reminds people who already have their upload link, and only about what's missing."],
    ["Nunca pide datos bancarios, contraseñas ni nada fuera de la lista.", "Never asks for bank details, passwords or anything off the list."],
    ["Lo que suben se contrasta con Catastro, el Registro y los registros de cada comunidad.", "Uploads are checked against Catastro, the Land Registry and regional registers."],
    ["Respeta el horario de envío y el botón «Parar agentes».", "Respects the sending hours and the «Stop agents» button."],
  ],
  anuncios: [
    ["No inventa metros, estancias, reformas ni vistas: solo datos del expediente y lo que se ve en las fotos.", "Never invents size, rooms, renovations or views: only file data and what the photos show."],
    ["Nunca publica: el anuncio lo revisas y lo apruebas tú.", "Never publishes: you review and approve the listing."],
    ["Incluye la letra del certificado energético si consta y avisa si falta.", "Includes the energy rating if available and warns if it's missing."],
    ["Nada de publicidad engañosa ni datos personales.", "No misleading advertising or personal data."],
  ],
  seguimiento: [
    ["Nunca escribe a quien pidió no ser contactado.", "Never writes to anyone who asked not to be contacted."],
    ["No pasa del número de seguimientos que digas.", "Never goes over the number of follow-ups you set."],
    ["No promete precios ni condiciones que no hayas dado.", "Doesn't promise prices or terms you haven't given."],
    ["Nunca tiene en cuenta origen, nacionalidad, sexo, edad, religión o discapacidad (Ley 15/2022).", "Never considers origin, nationality, sex, age, religion or disability."],
  ],
};

const COPY: Record<Kind, { sub: [string, string]; on: [string, string]; empty: [string, string]; trial: [string, string]; trialBusy: [string, string]; trialHelp: [string, string] }> = {
  captacion: {
    sub: ["Seguimiento de propuestas, propietarios parados y contratos que terminan. Lo envía siempre una persona.", "Proposal follow-ups, stalled owners and ending contracts. A person always sends."],
    on: ["Activo: revisa cada mañana tus propuestas, tus propietarios en captación y los contratos de alquiler", "Active: every morning it checks your proposals, owners in acquisition and rental contracts"],
    empty: ["Nada pendiente. Cuando toque escribir a un propietario, aquí tendrás el mensaje preparado.", "Nothing pending. When an owner needs a message, it will be ready here."],
    trial: ["Ver a quién escribiría hoy", "See who it would write to today"], trialBusy: ["Revisando tu captación…", "Checking your acquisition…"],
    trialHelp: ["A qué propietarios escribiría ahora y qué les diría, con tus instrucciones. No se envía nada.", "Which owners it would write to now and what it would say. Nothing is sent."],
  },
  documentacion: {
    sub: ["Recuerda al propietario y al administrador lo que falta, con su enlace de subida.", "Reminds the owner and the manager what's missing, with their upload link."],
    on: ["Activo: revisa cada mañana los expedientes con enlace de subida y documentos pendientes", "Active: every morning it checks files with an upload link and pending documents"],
    empty: ["Nada pendiente. Cuando toque recordar algo, aquí tendrás el mensaje preparado.", "Nothing pending. When a reminder is due, the message will be ready here."],
    trial: ["Ver qué recordaría hoy", "See what it would remind today"], trialBusy: ["Revisando tus expedientes…", "Checking your files…"],
    trialHelp: ["Qué recordatorios prepararía ahora con tus instrucciones. No se envía nada.", "Which reminders it would draft now with your instructions. Nothing is sent."],
  },
  anuncios: {
    sub: ["Prepara el anuncio en español, catalán e inglés con tu estilo. Publicarlo siempre lo decides tú.", "Writes the listing in Spanish, Catalan and English in your style. Publishing is always your call."],
    on: ["Activo: usa tus instrucciones en cada anuncio que prepara", "Active: uses your instructions in every listing it writes"],
    empty: ["", ""],
    trial: ["Probar con tu último inmueble", "Test with your latest property"], trialBusy: ["Escribiendo el anuncio…", "Writing the listing…"],
    trialHelp: ["Cómo quedaría el anuncio de tu inmueble más reciente con estas instrucciones. No se guarda en el inmueble.", "How the listing of your latest property would look with these instructions. It isn't saved to the property."],
  },
  seguimiento: {
    sub: ["Pregunta qué le pareció la visita y retoma a quien lleva días sin responder.", "Asks how the viewing went and follows up with whoever has gone quiet."],
    on: ["Activo: revisa cada mañana las visitas de ayer y a quién retomar", "Active: every morning it checks yesterday's viewings and who to follow up"],
    empty: ["Nada pendiente. Cuando toque hacer seguimiento a alguien, aquí tendrás el mensaje preparado.", "Nothing pending. When a follow-up is due, the message will be ready here."],
    trial: ["Ver a quién escribiría hoy", "See who it would write to today"], trialBusy: ["Revisando tus oportunidades…", "Checking your opportunities…"],
    trialHelp: ["A quién escribiría ahora y qué le diría, con tus instrucciones. No se envía nada.", "Who it would write to now and what it would say. Nothing is sent."],
  },
};

const whoOf = (r: Run, t: T) => r.agency_contacts?.full_name ?? r.recipient ?? t("Sin destinatario", "No recipient");
const whereOf = (r: Run, lang: string) => [r.agency_assets?.title || r.agency_assets?.address, new Date(r.created_at).toLocaleString(locale(lang as "es"), { dateStyle: "short", timeStyle: "short" })].filter(Boolean).join(" · ");

export default async function AgentPage({ params, searchParams }: { params: Promise<{ kind: string }>; searchParams: Promise<{ v?: string }> }) {
  const { kind } = await params;
  if (!isKind(kind)) notFound();
  const m = await requireMembership(`/panel/agentes/${kind}`);
  const lang = await getLang();
  const t = makeT(lang);
  const v = (await searchParams).v ?? "config";
  const sends = kind !== "anuncios";
  const [agent, pending, scheduled, trialRuns, done, versions, conns] = await Promise.all([
    getAgent(m.agency.id, kind as AgentKind),
    sends ? listRuns(m.agency.id, ["propuesta"], 30, kind) : Promise.resolve([]),
    sends ? listRuns(m.agency.id, ["programada"], 50, kind) : Promise.resolve([]),
    v === "ensayo" ? listRuns(m.agency.id, ["ensayo"], 10, kind) : Promise.resolve([]),
    v === "historial" && sends ? listRuns(m.agency.id, ["enviada", "descartada"], 30, kind) : Promise.resolve([]),
    v === "historial" ? listVersions(m.agency.id, kind) : Promise.resolve([]),
    listConnections(m.agency.id),
  ]);
  const c = CATALOG.find((x) => x.kind === kind)!;
  const copy = COPY[kind];
  const admin = canManage(m);
  const send = conns.some(canSend);
  const path = `/panel/agentes/${kind}`;
  const TABS: [string, string][] = [
    ["config", t("Configurar", "Configure")],
    ...(scheduled.length ? [["programados", t(`Programados (${scheduled.length})`, `Scheduled (${scheduled.length})`)] as [string, string]] : []),
    ...(sends ? [["propuestas", t(`Por aprobar${pending.length ? ` (${pending.length})` : ""}`, `To approve${pending.length ? ` (${pending.length})` : ""}`)] as [string, string]] : []),
    ["ensayo", t("Ensayo", "Trial")],
    ["historial", t("Historial", "History")],
  ];
  const W: Record<Autonomy, string> = { borrador: t("Solo borrador", "Draft only"), aprobacion: t("Con tu aprobación", "With your approval"), automatico: t("Automático", "Automatic") };
  const rows = understood(kind, agent.rules, t).filter(([, x]) => x);
  return (
    <PanelShell m={m} current="/panel/agentes" title={t(...c.name)} sub={t(...copy.sub)}
      actions={admin ? <form action={toggleAgentAction}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="on" value={agent.enabled ? "0" : "1"} /><button className={`btn ${agent.enabled ? "ghost" : "acc"}`} type="submit">{agent.enabled ? t("Pausar el agente", "Pause agent") : t("Activar el agente", "Activate agent")}</button></form> : undefined}>
      <div className="ag">
        <p className="ag-status"><span className={`ag-state${agent.enabled ? " on" : ""}`}><i />{agent.enabled ? t(...copy.on) : t("Sin activar", "Not active")}</span>
          {sends && <span className="muted t-13">{send ? t("Envía desde el correo de la agencia", "Sends from the agency email") : <>{t("Sin correo con permiso para enviar: dejará los mensajes listos para copiar.", "No email with permission to send: messages will be ready to copy.")} <Link href="/panel/ajustes/correo">{t("Conectar", "Connect")}</Link></>}</span>}
          {kind === "anuncios" && <Link className="t-13" href="/panel/inmuebles">{t("Ir a Inmuebles", "Go to Properties")}</Link>}</p>
        <nav className="ag-tabs" aria-label={t("Secciones del agente", "Agent sections")}>{TABS.map(([k, l]) => <Link key={k} href={`${path}?v=${k}`} className={k === v ? "on" : undefined} aria-current={k === v ? "page" : undefined}>{l}</Link>)}</nav>

        {v === "config" && (
          <div className="ag-cfg">
            <div>
              <section className="ag-box">
                <h2>{t("Qué hace", "What it does")}</h2>
                <p className="ag-help">{t("Escríbelo como se lo explicarías a una persona nueva en la agencia. Ya viene con un texto de partida.", "Write it as you'd explain it to a new person at the agency. It comes with a starter text.")}</p>
                <InstructionsForm kind={kind} initial={agent.instructions} canEdit={admin} updated={agent.updated_at ? t(`Versión ${agent.version} · ${new Date(agent.updated_at).toLocaleDateString(locale(lang))}`, `Version ${agent.version} · ${new Date(agent.updated_at).toLocaleDateString(locale(lang))}`) : null} />
              </section>
              <section className="ag-box">
                <h2>{t("Qué hace solo y qué te pregunta", "What it does alone and what it asks")}</h2>
                <p className="ag-help">{kind === "anuncios"
                  ? t("«Solo, cuando hay fotos» prepara el anuncio de cada inmueble con el informe listo y al menos 3 fotos, como mucho 5 al día. Lo verás en el inmueble, sin aprobar.", "«On its own» writes the listing for each property with a ready report and at least 3 photos, up to 5 a day. You'll see it in the property, unapproved.")
                  : t("«Automático» envía el mensaje desde tu correo dentro del horario de envío, tras el plazo para deshacer (se configuran en el agente de interesados). «Con tu aprobación» lo deja en «Por aprobar».", "«Automatic» sends from your email within the sending hours, after the undo window (set in the lead agent). «With your approval» leaves it in «To approve».")}</p>
                <table className="ag-auto"><tbody>{actionsFor(kind).map((a) => (
                  <tr key={a.key}><td>{t(...a.label)}</td><td style={{ textAlign: "right" }}>
                    <form action={setAutonomyAction} className="ag-seg" role="group" aria-label={t(...a.label)}>
                      <input type="hidden" name="kind" value={kind} />
                      <input type="hidden" name="action" value={a.key} />
                      {(a.options ?? (["borrador", "aprobacion", "automatico"] as Autonomy[])).map((x) => <button key={x} type="submit" name="value" value={x} className={agent.autonomy[a.key] === x ? "on" : undefined} aria-pressed={agent.autonomy[a.key] === x} disabled={!admin}>{a.words?.[x] ? t(...a.words[x]!) : W[x]}</button>)}
                    </form>
                  </td></tr>
                ))}</tbody></table>
              </section>
            </div>
            <div>
              <section className="ag-box">
                <h2>{t("Lo que ha entendido", "What it understood")}</h2>
                <p className="ag-help">{t("Revisa que coincide con lo que quieres. Lo que no digas, se queda en el valor de partida.", "Check it matches what you want. Anything you don't say keeps its default.")}</p>
                {rows.length ? <ul className="ag-rules">{rows.map(([k, x], i) => <li key={i}><span className="k">{k}</span><span>{x}</span></li>)}</ul> : <p className="muted t-14" style={{ margin: 0 }}>{t("Guarda las instrucciones para ver aquí lo que aplicará el agente.", "Save the instructions to see here what the agent will apply.")}</p>}
              </section>
              <section className="ag-box">
                <h2>{t("Límites que no se pueden cambiar", "Limits that can't be changed")}</h2>
                <ul className="ag-lock">{LOCKS[kind].map((l, i) => <li key={i}><Lock />{t(...l)}</li>)}</ul>
              </section>
              {admin && <div className="ag-actions"><Link className="btn acc" href={`${path}?v=ensayo`}>{t("Probar antes de activar", "Test before activating")}</Link></div>}
            </div>
          </div>
        )}

        {v === "programados" && (
          <ul className="ag-runs">{scheduled.map((r) => (
            <li key={r.id} className="ag-run">
              <div className="ag-run-h"><b>{whoOf(r, t)}</b><span className="muted t-13">{r.agency_assets?.title || r.agency_assets?.address}</span><span className="chip"><i />{t("Sale", "Sends")} {r.scheduled_send_at ? new Date(r.scheduled_send_at).toLocaleString(locale(lang), { dateStyle: "short", timeStyle: "short" }) : ""}</span></div>
              <p className="ag-run-why">{r.decision}</p>
              {r.draft && <details><summary>{t("Ver el mensaje", "See the message")}</summary><p className="ag-draft-ro">{r.draft}</p></details>}
              <form action={cancelScheduledAction} className="ag-run-actions"><input type="hidden" name="id" value={r.id} /><button className="btn ghost sm" type="submit">{t("Cancelar envío", "Cancel send")}</button></form>
            </li>
          ))}</ul>
        )}

        {v === "propuestas" && (pending.length
          ? <ul className="ag-runs">{pending.map((r) => <RunCard key={r.id} id={r.id} who={whoOf(r, t)} where={whereOf(r, lang)} decision={r.decision} draft={r.draft} action={r.action} canSend={send} />)}</ul>
          : <p className="ag-note">{agent.enabled ? t(...copy.empty) : t("Activa el agente para que empiece a trabajar.", "Activate the agent so it starts working.")}</p>)}

        {v === "ensayo" && (
          <>
            <p className="ag-help" style={{ marginTop: 0 }}>{t(...copy.trialHelp)}</p>
            {admin && <TrialButton kind={kind} label={t(...copy.trial)} busyLabel={t(...copy.trialBusy)} />}
            {!!trialRuns.length && <ul className="ag-runs">{trialRuns.map((r) => (
              <li key={r.id} className="ag-run"><div className="ag-run-h"><b>{kind === "anuncios" ? r.agency_assets?.address || r.agency_assets?.title : whoOf(r, t)}</b><span className="muted t-13">{kind === "anuncios" ? null : r.agency_assets?.title || r.agency_assets?.address}</span></div><p className="ag-run-why">{r.decision}</p>
                {r.draft && (kind === "anuncios" ? <p className="ag-draft-ro">{r.draft}</p> : <details><summary>{t("Ver el mensaje que habría preparado", "See the message it would have drafted")}</summary><p className="ag-draft-ro">{r.draft}</p></details>)}</li>
            ))}</ul>}
          </>
        )}

        {v === "historial" && (
          <div className="ag-cfg">
            {sends && <section className="ag-box">
              <h2>{t("Lo que ha hecho", "What it did")}</h2>
              {done.length ? <ul className="ag-log">{done.map((r) => <li key={r.id}><time>{new Date(r.decided_at ?? r.created_at).toLocaleDateString(locale(lang))}</time><span>{r.status === "enviada" ? t("Enviado", "Sent") : t("Descartado", "Discarded")} · {whoOf(r, t)}<small>{r.decision} · v{r.agent_version}</small></span></li>)}</ul> : <p className="muted t-14" style={{ margin: 0 }}>{t("Aún no hay acciones.", "No actions yet.")}</p>}
            </section>}
            <section className="ag-box">
              <h2>{t("Versiones", "Versions")}</h2>
              {versions.length ? <table className="ag-ver"><tbody>{versions.map((x, i) => (
                <tr key={x.version}><td><b>v{x.version}{i === 0 ? t(" · actual", " · current") : ""}</b><small>{new Date(x.created_at).toLocaleDateString(locale(lang))} · {x.note}</small></td><td style={{ textAlign: "right" }}>{i > 0 && admin && <form action={restoreVersionAction}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="version" value={x.version} /><button className="btn ghost sm" type="submit">{t("Volver a esta", "Restore")}</button></form>}</td></tr>
              ))}</tbody></table> : <p className="muted t-14" style={{ margin: 0 }}>{t("Cada cambio en las instrucciones o en la autonomía crea una versión.", "Each change to the instructions or autonomy creates a version.")}</p>}
            </section>
          </div>
        )}
      </div>
    </PanelShell>
  );
}

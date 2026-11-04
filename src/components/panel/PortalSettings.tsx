"use client";
import { useActionState } from "react";
import Link from "@/i18n/Link";
import { useLang, useT } from "@/i18n/client";
import { feedTokenAction, portalConnectionAction } from "@/app/panel/portal-actions";
import { PORTALS, type PortalId } from "@/lib/agency/portals-core";
import { CopyField } from "./CopyField";
import { Msg, Submit } from "./Forms";

type Conn = { portal: PortalId; status: "pendiente" | "solicitado" | "activo" | "pausado"; hasCredentials: boolean; updated_at: string | null };
type Incomplete = { id: string; label: string; missing: string[] };

const STATUS: Record<Conn["status"], [string, string, string]> = { pendiente: ["", "Sin conectar", "Not connected"], solicitado: ["warn", "Solicitado", "Requested"], activo: ["ok", "Activo", "Active"], pausado: ["", "Pausado", "Paused"] };

/** Instrucciones por portal: qué tiene que hacer la agencia hoy. */
function Steps({ portal }: { portal: PortalId }) {
  const t = useT();
  switch (portal) {
    case "kyero": return <ol>
      <li>{t("Copia la URL del feed de arriba.", "Copy the feed URL above.")}</li>
      <li>{t("Envíala al soporte de Kyero desde tu cuenta de agencia y pide que la asocien a tu cuenta (formato Kyero V3).", "Send it to Kyero support from your agency account and ask them to link it to your account (Kyero V3 format).")}</li>
      <li>{t("Kyero la valida y la lee a diario. Marca aquí «Activo» cuando la acepten.", "Kyero validates it and reads it daily. Mark it «Active» here once accepted.")}</li>
    </ol>;
    case "thinkspain": return <ol>
      <li>{t("Envía la URL del feed al soporte de thinkSPAIN indicando que es formato Kyero V3.", "Send the feed URL to thinkSPAIN support, saying it is Kyero V3 format.")}</li>
      <li>{t("Cuando confirmen la importación, márcalo como «Activo».", "Once they confirm the import, mark it «Active».")}</li>
    </ol>;
    case "fotocasa": return <ol>
      <li>{t("Pide a tu comercial de Fotocasa la «pasarela API» para software externo (o en Fotocasa Pro: Importación de contenido → enlazar con un CRM externo).", "Ask your Fotocasa sales rep for the «API gateway» for external software (or in Fotocasa Pro: Content import → link to an external CRM).")}</li>
      <li>{t("Guarda aquí la clave de API o el usuario, la clave y los ID que te den. Publicar en Fotocasa también publica en habitaclia.", "Save here the API key or the user, password and IDs they give you. Publishing on Fotocasa also publishes on habitaclia.")}</li>
      <li>{t("La publicación automática se activa cuando Urbalens complete su alta como proveedor de Fotocasa (en curso).", "Automatic publishing turns on once Urbalens completes its registration as a Fotocasa provider (in progress).")}</li>
    </ol>;
    case "pisoscom": return <ol>
      <li>{t("Necesitas tener contratada la publicación en pisos.com.", "You need a pisos.com publishing plan.")}</li>
      <li>{t("La pasarela se activa cuando pisos.com nos facilite su formato (en curso). Marca «Solicitado» si ya lo has pedido a tu comercial.", "The gateway turns on once pisos.com provides its format (in progress). Mark «Requested» if you've already asked your rep.")}</li>
    </ol>;
    default: return <p className="muted t-13" style={{ margin: 0 }}>{t("Sin integración por ahora.", "No integration yet.")}</p>;
  }
}

function Connection({ c, admin }: { c: Conn; admin: boolean }) {
  const t = useT();
  const [s, action] = useActionState(portalConnectionAction, {});
  const p = PORTALS[c.portal];
  const [cls, es, en] = STATUS[c.status];
  return (
    <li className="pr-item">
      <header><b>{p.name}</b><span className={`chip ${cls}`}><i />{t(es, en)}</span></header>
      <Steps portal={c.portal} />
      {admin && (
        <form action={action} className="stack" style={{ gap: 8 }}>
          <input type="hidden" name="portal" value={c.portal} />
          {c.portal === "fotocasa" && (
            c.hasCredentials
              ? <p className="ok-msg t-13" style={{ margin: 0 }}>{t("Claves guardadas", "Keys saved")}{c.updated_at ? ` · ${new Date(c.updated_at).toLocaleDateString()}` : ""}. {t("No se muestran por seguridad.", "Not shown for security.")} <label className="crm-check" style={{ display: "inline-flex" }}><input type="checkbox" name="clear_credentials" value="1" /> {t("Borrarlas", "Delete them")}</label></p>
              : <div className="pr-creds">
                  <input type="hidden" name="save_credentials" value="1" />
                  <label className="field">{t("Clave de API", "API key")}<input className="input" name="api_key" autoComplete="off" /></label>
                  <label className="field">{t("Usuario", "User")}<input className="input" name="user" autoComplete="off" /></label>
                  <label className="field">{t("Clave", "Password")}<input className="input" name="password" type="password" autoComplete="new-password" /></label>
                  <label className="field">{t("ID de agencia", "Agency ID")}<input className="input" name="agency_id" autoComplete="off" /></label>
                  <label className="field">{t("ID de agente", "Agent ID")}<input className="input" name="agent_id" autoComplete="off" /></label>
                </div>
          )}
          <div className="auto-actions">
            <label className="field" style={{ minWidth: 160 }}>{t("Estado", "Status")}
              <select className="input" name="status" defaultValue={c.status}>
                {(Object.keys(STATUS) as Conn["status"][]).map((k) => <option key={k} value={k}>{t(STATUS[k][1], STATUS[k][2])}</option>)}
              </select>
            </label>
            <div style={{ alignSelf: "end" }}><Submit pending={t("Guardando…", "Saving…")}>{t("Guardar", "Save")}</Submit></div>
          </div>
          <Msg s={s} />
        </form>
      )}
    </li>
  );
}

/** Ajustes · Portales: feed de la agencia y conexión con cada portal. */
export function PortalSettings({ feedUrl, admin, inFeed, incomplete, connections }: { feedUrl: string | null; admin: boolean; inFeed: number; incomplete: Incomplete[]; connections: Conn[] }) {
  const t = useT();
  const lang = useLang();
  const [s, action] = useActionState(feedTokenAction, {});
  return (
    <div className="stack" id="portales">
      <h2 style={{ margin: "18px 0 0" }}>{t("Portales", "Portals")}</h2>
      <p style={{ margin: 0 }}>{t("Marca «Publicar en portales» en cada inmueble y conecta aquí los portales. Solo se publican anuncios aprobados y con los datos que pide cada portal. Idealista no permite publicar desde herramientas externas.", "Tick «Publish on portals» on each property and connect the portals here. Only approved listings with the data each portal requires are published. Idealista doesn't allow publishing from external tools.")}</p>
      <section className="card pr-feed" style={{ padding: 18 }}>
        <div className="eyebrow">{t("Feed de la agencia · formato Kyero V3", "Agency feed · Kyero V3 format")}</div>
        {feedUrl ? <CopyField value={feedUrl} /> : <p className="muted" style={{ margin: 0 }}>{t("Aún no hay feed. Créalo para conectar Kyero, thinkSPAIN y otros portales que aceptan este formato.", "No feed yet. Create it to connect Kyero, thinkSPAIN and other portals that accept this format.")}</p>}
        <div className="pr-stats">
          <span><b>{inFeed}</b> {t(inFeed === 1 ? "inmueble en el feed" : "inmuebles en el feed", inFeed === 1 ? "property in the feed" : "properties in the feed")}</span>
          {!!incomplete.length && <span className="muted">{t(`${incomplete.length} marcado${incomplete.length === 1 ? "" : "s"} con datos pendientes`, `${incomplete.length} ticked with missing data`)}</span>}
        </div>
        {!!incomplete.length && (
          <ul className="doclist">{incomplete.slice(0, 8).map((x) => <li key={x.id}><Link href={`/panel/inmuebles/${x.id}#portales`}>{x.label}</Link><span className="muted t-13">{x.missing.join(" · ")}</span></li>)}</ul>
        )}
        {admin && (
          <form action={action} className="auto-actions">
            {feedUrl && <input type="hidden" name="regenerate" value="1" />}
            <Submit pending={t("Creando…", "Creating…")}>{feedUrl ? t("Cambiar el enlace", "Change the link") : t("Crear el feed", "Create the feed")}</Submit>
            {feedUrl && <span className="muted t-12">{t("Si lo cambias, el enlace anterior deja de funcionar y tendrás que darlo de nuevo a los portales.", "If you change it, the old link stops working and you'll need to give the new one to the portals.")}</span>}
          </form>
        )}
        <Msg s={s} />
      </section>
      <ul className="pr-list">{connections.map((c) => <Connection key={c.portal} c={c} admin={admin} />)}</ul>
      {lang === "en" && <p className="muted t-12" style={{ margin: 0 }}>Portal names and instructions refer to Spanish property portals.</p>}
    </div>
  );
}

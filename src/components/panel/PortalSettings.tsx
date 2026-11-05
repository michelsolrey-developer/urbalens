"use client";
import { useActionState, useState } from "react";
import Link from "@/i18n/Link";
import { useLang, useT } from "@/i18n/client";
import { feedTokenAction, portalConnectionAction } from "@/app/panel/portal-actions";
import { CRED_FIELDS, PORTAL_CREDS, PORTALS, type CredField, type PortalId } from "@/lib/agency/portals-core";
import { CopyField } from "./CopyField";
import { Msg, Submit } from "./Forms";

type Conn = { portal: PortalId; status: "pendiente" | "solicitado" | "activo" | "pausado"; hasCredentials: boolean; saved: Partial<Record<CredField, string>>; updated_at: string | null };
type Incomplete = { id: string; label: string; missing: string[] };

const STATUS: Record<Conn["status"], [string, string, string]> = { pendiente: ["", "Sin conectar", "Not connected"], solicitado: ["warn", "Solicitado", "Requested"], activo: ["ok", "Activo", "Active"], pausado: ["", "Pausado", "Paused"] };

/** Qué tiene que hacer la agencia hoy en cada portal. */
function Steps({ portal }: { portal: PortalId }) {
  const t = useT();
  switch (portal) {
    case "fotocasa": return <ol>
      <li>{t("Pide a tu comercial de Fotocasa la «pasarela API» para software externo (o en Fotocasa Pro: Importación de contenido → enlazar con un CRM externo).", "Ask your Fotocasa rep for the «API gateway» for external software (or in Fotocasa Pro: Content import → link to an external CRM).")}</li>
      <li>{t("Pega aquí la clave de API, o el usuario, la contraseña y los ID que te den. Publicar en Fotocasa también publica en habitaclia y Milanuncios.", "Paste the API key here, or the user, password and IDs they give you. Publishing on Fotocasa also publishes on habitaclia and Milanuncios.")}</li>
    </ol>;
    case "pisoscom": return <ol>
      <li>{t("Necesitas tener contratada la publicación en pisos.com.", "You need a pisos.com publishing plan.")}</li>
      <li>{t("Pide a tu comercial la clave de la API de pisos.com para software externo y pégala aquí.", "Ask your rep for the pisos.com API key for external software and paste it here.")}</li>
    </ol>;
    case "yaencontre": return <ol>
      <li>{t("Pide a Yaencontre la clave de API para publicar desde software externo y pégala aquí.", "Ask Yaencontre for the API key to publish from external software and paste it here.")}</li>
    </ol>;
    case "kyero": return <ol>
      <li>{t("Copia la URL de Kyero (abajo).", "Copy the Kyero URL (below).")}</li>
      <li>{t("Envíala al soporte de Kyero desde tu cuenta y pide que la asocien a ella (formato Kyero V3). La leen a diario.", "Send it to Kyero support from your account and ask them to link it (Kyero V3 format). They read it daily.")}</li>
    </ol>;
    case "thinkspain": return <ol>
      <li>{t("Envía la URL de thinkSPAIN (abajo) a su soporte indicando que es formato Kyero V3.", "Send the thinkSPAIN URL (below) to their support, saying it is Kyero V3 format.")}</li>
    </ol>;
  }
}

function PortalCard({ c, admin, feedBase }: { c: Conn; admin: boolean; feedBase: string | null }) {
  const t = useT();
  const lang = useLang();
  const [s, action] = useActionState(portalConnectionAction, {});
  const [edit, setEdit] = useState(!c.hasCredentials);
  const p = PORTALS[c.portal];
  const creds = PORTAL_CREDS[c.portal];
  const [cls, es, en] = STATUS[c.status];
  const label = (f: CredField) => (lang === "en" ? CRED_FIELDS[f].en : CRED_FIELDS[f].es);
  return (
    <li className="pr-item">
      <header>
        <div><b>{p.name}</b><div className="muted t-12">{p.how === "api" ? t("Conexión con clave de API", "API key connection") : t("Conexión con la URL del feed", "Feed URL connection")}</div></div>
        <span className={`chip ${cls}`}><i />{t(es, en)}</span>
      </header>
      <Steps portal={c.portal} />
      {p.how === "feed" && (feedBase ? <CopyField value={`${feedBase}/${c.portal}.xml`} /> : <p className="muted t-13" style={{ margin: 0 }}>{t("Crea el feed de la agencia (arriba) para obtener esta URL.", "Create the agency feed (above) to get this URL.")}</p>)}
      {admin ? (
        <form action={action} className="stack" style={{ gap: 8 }}>
          <input type="hidden" name="portal" value={c.portal} />
          {creds && (c.hasCredentials && !edit ? (
            <div className="pr-saved">
              <span className="ok-msg t-13">{t("Claves guardadas", "Keys saved")}{c.updated_at ? ` · ${new Date(c.updated_at).toLocaleDateString(lang === "en" ? "en-GB" : "es-ES")}` : ""}</span>
              <span className="muted t-13">{Object.entries(c.saved).map(([k, v]) => `${label(k as CredField)}: ${v}`).join(" · ")}</span>
              <span className="pr-saved-actions">
                <button type="button" className="as-link" onClick={() => setEdit(true)}>{t("Cambiar", "Change")}</button>
                <label className="crm-check"><input type="checkbox" name="clear_credentials" value="1" /> {t("Borrar al guardar", "Delete on save")}</label>
              </span>
            </div>
          ) : (
            <div className="pr-creds">
              <input type="hidden" name="save_credentials" value="1" />
              {creds.fields.map((f) => (
                <label key={f} className="field">{label(f)}
                  <input className="input" name={f} type={CRED_FIELDS[f].secret ? "password" : "text"} autoComplete={CRED_FIELDS[f].secret ? "new-password" : "off"} spellCheck={false} />
                </label>
              ))}
            </div>
          ))}
          <div className="auto-actions">
            <label className="field" style={{ minWidth: 160 }}>{t("Estado", "Status")}
              <select className="input" name="status" defaultValue={c.status}>
                {(Object.keys(STATUS) as Conn["status"][]).map((k) => <option key={k} value={k}>{t(STATUS[k][1], STATUS[k][2])}</option>)}
              </select>
            </label>
            <div style={{ alignSelf: "end" }}><Submit pending={t("Guardando…", "Saving…")}>{creds && edit ? t("Guardar claves", "Save keys") : t("Guardar", "Save")}</Submit></div>
            {creds && c.hasCredentials && edit && <button type="button" className="as-link" style={{ alignSelf: "end" }} onClick={() => setEdit(false)}>{t("Cancelar", "Cancel")}</button>}
          </div>
          {p.how === "api" && <p className="muted t-12" style={{ margin: 0 }}>{t("Las claves se guardan cifradas en el servidor y no se vuelven a mostrar. La publicación automática en este portal se activa cuando el portal da de alta a Urbalens como software integrado.", "Keys are stored encrypted on the server and never shown again. Automatic publishing on this portal turns on once the portal registers Urbalens as integrated software.")}</p>}
          <Msg s={s} />
        </form>
      ) : <p className="muted t-13" style={{ margin: 0 }}>{t("Solo los administradores pueden conectar portales.", "Only admins can connect portals.")}</p>}
    </li>
  );
}

/** Ajustes · Portales: conexión con cada portal (claves de API o feed) y lo que se publica. */
export function PortalSettings({ feedBase, admin, inFeed, incomplete, connections }: { feedBase: string | null; admin: boolean; inFeed: number; incomplete: Incomplete[]; connections: Conn[] }) {
  const t = useT();
  const [s, action] = useActionState(feedTokenAction, {});
  const api = connections.filter((c) => PORTALS[c.portal].how === "api");
  const feed = connections.filter((c) => PORTALS[c.portal].how === "feed");
  return (
    <div className="stack" id="portales">
      <p style={{ margin: 0 }}>{t("Conecta aquí cada portal una sola vez. Después publicas cada inmueble desde «Inmuebles» con un clic. Solo se publican anuncios aprobados y con los datos que pide cada portal. Idealista no permite publicar desde herramientas externas.", "Connect each portal here once. Then publish each property from «Properties» with one click. Only approved listings with the data each portal requires are published. Idealista doesn't allow publishing from external tools.")}</p>
      <div className="pr-stats card" style={{ padding: "12px 16px" }}>
        <span><b>{inFeed}</b> {t(inFeed === 1 ? "inmueble listo para portales" : "inmuebles listos para portales", inFeed === 1 ? "property ready for portals" : "properties ready for portals")}</span>
        {!!incomplete.length && <span className="muted">{t(`${incomplete.length} marcado${incomplete.length === 1 ? "" : "s"} con datos pendientes`, `${incomplete.length} ticked with missing data`)}</span>}
        <Link href="/panel/inmuebles?portales=1">{t("Ver en Inmuebles", "See in Properties")}</Link>
      </div>
      {!!incomplete.length && (
        <ul className="doclist">{incomplete.slice(0, 8).map((x) => <li key={x.id}><Link href={`/panel/inmuebles/${x.id}#portales`}>{x.label}</Link><span className="muted t-13">{x.missing.join(" · ")}</span></li>)}</ul>
      )}

      <h2 className="pr-h">{t("Portales con clave de API", "Portals with an API key")}</h2>
      <ul className="pr-list">{api.map((c) => <PortalCard key={c.portal} c={c} admin={admin} feedBase={feedBase} />)}</ul>

      <h2 className="pr-h">{t("Portales con feed", "Feed portals")}</h2>
      <section className="card pr-feed" style={{ padding: 18 }}>
        <div className="eyebrow">{t("Feed de la agencia · formato Kyero V3", "Agency feed · Kyero V3 format")}</div>
        <p className="muted t-13" style={{ margin: 0 }}>{feedBase ? t("Cada portal tiene su URL (en su tarjeta) con los inmuebles elegidos para él.", "Each portal has its own URL (on its card) with the properties chosen for it.") : t("Aún no hay feed. Créalo para conectar Kyero, thinkSPAIN y otros portales que aceptan este formato.", "No feed yet. Create it to connect Kyero, thinkSPAIN and other portals that accept this format.")}</p>
        {admin && (
          <form action={action} className="auto-actions">
            {feedBase && <input type="hidden" name="regenerate" value="1" />}
            <Submit pending={t("Creando…", "Creating…")}>{feedBase ? t("Cambiar los enlaces", "Change the links") : t("Crear el feed", "Create the feed")}</Submit>
            {feedBase && <span className="muted t-12">{t("Si lo cambias, el enlace anterior deja de funcionar y tendrás que darlo de nuevo a los portales.", "If you change it, the old link stops working and you'll need to give the new one to the portals.")}</span>}
          </form>
        )}
        <Msg s={s} />
      </section>
      <ul className="pr-list">{feed.map((c) => <PortalCard key={c.portal} c={c} admin={admin} feedBase={feedBase} />)}</ul>
    </div>
  );
}

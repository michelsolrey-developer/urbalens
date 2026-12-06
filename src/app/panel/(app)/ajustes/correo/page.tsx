import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/PanelShell";
import { canManage, requireMembership } from "@/lib/agency/service";
import { canSend, listConnections } from "@/lib/agency/connections";
import { createAdminClient } from "@/lib/supabase/admin";
import { disconnectAction } from "@/app/panel/connection-actions";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Agency email" : "Correo de la agencia", robots: { index: false } };
}

const ERR: Record<string, [string, string]> = {
  cancelado: ["Has cancelado la conexión en Google.", "You cancelled the connection in Google."],
  sesion: ["La sesión ha cambiado durante la conexión. Vuelve a intentarlo.", "Your session changed during the connection. Please try again."],
  permiso: ["Solo el propietario o un administrador puede conectar el correo de la agencia.", "Only the owner or an admin can connect the agency email."],
  "sin-token": ["Google no ha dado acceso permanente. Vuelve a conectar y acepta todos los permisos.", "Google didn't grant ongoing access. Connect again and accept all permissions."],
  "permisos-correo": ["Falta el permiso para leer el correo. Vuelve a conectar y marca la casilla de Gmail.", "The permission to read email is missing. Connect again and tick the Gmail box."],
  google: ["Google no ha respondido bien. Prueba de nuevo en unos minutos.", "Google didn't respond properly. Try again in a few minutes."],
};

/** Ajustes › Correo de la agencia: conectar Gmail o Google Workspace para que el agente lea a los interesados. */
export default async function MailSettings({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const m = await requireMembership("/panel/ajustes/correo");
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const [conns, { data: recent }] = await Promise.all([
    listConnections(m.agency.id),
    createAdminClient().from("agency_inbox_messages").select("id, from_name, from_email, subject, received_at, kind, portal, lead_id").eq("agency_id", m.agency.id).neq("kind", "otro").order("received_at", { ascending: false }).limit(10),
  ]);
  const admin = canManage(m);
  const err = sp.error ? ERR[sp.error] ?? ERR.google : null;
  return (
    <PanelShell m={m} current="/panel/ajustes/correo" back title={t("Correo de la agencia", "Agency email")} sub={t("Conecta la bandeja donde te llegan los interesados de los portales. El agente los lee, crea la oportunidad y te la deja lista.", "Connect the inbox where portal enquiries arrive. The agent reads them, creates the opportunity and gets it ready for you.")}>
      <div className="stack" style={{ maxWidth: 760 }}>
        {sp.ok && <p className="ok-msg" role="status">{t("Correo conectado. Estamos leyendo los correos de los dos últimos días.", "Email connected. We're reading the last two days of email.")}</p>}
        {err && <p className="error" role="alert">{t(...err)}</p>}

        <section className="card" style={{ padding: 18 }}>
          <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>{t("Bandejas conectadas", "Connected inboxes")}</h2>
          {conns.length ? (
            <ul className="doclist" style={{ marginTop: 10 }}>{conns.map((c) => (
              <li key={c.id}>
                <div>
                  <b>{c.account_email}</b>
                  <div className="muted t-13">Google · {c.status === "activa" && !canSend(c) ? t("solo lectura: vuelve a conectar para que el agente pueda enviar · ", "read-only: reconnect so the agent can send · ") : ""}{c.status === "activa" ? (c.last_synced_at ? t(`leído por última vez el ${new Date(c.last_synced_at).toLocaleString(locale(lang))}`, `last read on ${new Date(c.last_synced_at).toLocaleString(locale(lang))}`) : t("conectando…", "connecting…")) : c.last_error ?? t("Desconectado", "Disconnected")}</div>
                </div>
                <span className={`chip ${c.status === "activa" ? "ok" : "no"}`}><i />{c.status === "activa" ? t("Conectado", "Connected") : t("Hay que reconectar", "Reconnect needed")}</span>
                {admin && <form action={disconnectAction}><input type="hidden" name="id" value={c.id} /><button className="btn ghost sm" type="submit">{t("Desconectar", "Disconnect")}</button></form>}
              </li>
            ))}</ul>
          ) : <p className="muted" style={{ margin: "6px 0 0" }}>{t("Aún no hay ninguna bandeja conectada.", "No inbox connected yet.")}</p>}
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginTop: 16 }}>
            {admin ? <a className="btn acc" href="/api/panel/conexiones/google">{conns.length ? t("Conectar otra cuenta de Google", "Connect another Google account") : t("Conectar Gmail o Google Workspace", "Connect Gmail or Google Workspace")}</a> : <span className="muted t-13">{t("Pide al propietario o a un administrador que conecte el correo.", "Ask the owner or an admin to connect the email.")}</span>}
            <span className="muted t-13">{t("Outlook y Microsoft 365, próximamente.", "Outlook and Microsoft 365, coming soon.")}</span>
          </div>
        </section>

        <section className="card" style={{ padding: 18 }}>
          <h2 style={{ margin: "0 0 8px", fontSize: 18 }}>{t("Qué hace Urbalens con tu correo", "What Urbalens does with your email")}</h2>
          <ul className="muted" style={{ margin: 0, paddingLeft: 18, display: "grid", gap: 6, fontSize: 14 }}>
            <li>{t("Lee los correos nuevos y envía solo las respuestas que apruebas o que has marcado como automáticas. No borra ni mueve nada de tu bandeja.", "It reads new emails and only sends the replies you approve or mark as automatic. It doesn't delete or move anything in your inbox.")}</li>
            <li>{t("Nunca ve tu contraseña. Puedes retirar el permiso aquí o en tu cuenta de Google.", "It never sees your password. You can withdraw access here or in your Google account.")}</li>
            <li>{t("De cada correo de un interesado guarda el remitente y el asunto para el historial; el texto no se guarda.", "From each enquiry it keeps the sender and subject for the history; the text isn't stored.")}</li>
            <li>{t("Los demás correos (facturas, proveedores, personales) se ignoran.", "Other emails (bills, suppliers, personal) are ignored.")}</li>
          </ul>
        </section>

        {!!recent?.length && (
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ margin: "0 0 4px", fontSize: 18 }}>{t("Últimos interesados leídos", "Latest enquiries read")}</h2>
            <ul className="doclist" style={{ marginTop: 10 }}>{recent.map((r) => (
              <li key={r.id}><div><b>{r.from_name || r.from_email}</b><div className="muted t-13">{[r.portal ?? t("Correo directo", "Direct email"), r.subject, r.received_at ? new Date(r.received_at).toLocaleString(locale(lang)) : null].filter(Boolean).join(" · ")}</div></div>{r.lead_id ? <a className="btn ghost sm" href="/panel/leads">{t("Ver oportunidad", "View opportunity")}</a> : <span className="muted t-13">{t("Sin datos de contacto", "No contact details")}</span>}</li>
            ))}</ul>
          </section>
        )}
      </div>
    </PanelShell>
  );
}

import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { portalSummary } from "@/lib/agency/portals";
import { IcAgent, IcBell, IcBrush, IcChevron, IcGlobe, IcMail, IcShield, IcUpload, IcUsers } from "@/components/panel/Icons";
import { getPrefs } from "@/lib/agency/notify";
import { NOTIF_KINDS } from "@/lib/agency/notify-core";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";
import { rulesView } from "@/lib/agency/decision";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Settings" : "Ajustes", robots: { index: false } };
}

/** Ajustes: una tarjeta por área (portales, marca, integración con el CRM, equipo). */
export default async function SettingsHub() {
  const m = await requireMembership("/panel/ajustes");
  const t = makeT(await getLang());
  const db = createAdminClient();
  const [rules, portals, { count: keys }, { count: members }, prefs, { count: devices }, { count: mail }] = await Promise.all([
    rulesView(m.agency.id).then((b) => b.flatMap((x) => x.rows)),
    portalSummary(m.agency.id),
    db.from("agency_api_keys").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).is("revoked_at", null),
    db.from("agency_members").select("user_id", { count: "exact", head: true }).eq("agency_id", m.agency.id),
    getPrefs(m.userId, m.role),
    db.from("push_subscriptions").select("id", { count: "exact", head: true }).eq("user_id", m.userId),
    db.from("agency_connections").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).eq("status", "activa"),
  ]);
  const cards = [
    {
      href: "/panel/ajustes/portales", icon: IcGlobe, title: t("Portales", "Portals"), main: true,
      text: t("Conecta Fotocasa, habitaclia, pisos.com y otros portales con sus claves de API y publica cada inmueble desde «Inmuebles».", "Connect Fotocasa, habitaclia, pisos.com and other portals with their API keys and publish each property from «Properties»."),
      meta: [t(`${portals.connected} de ${portals.total} portales conectados`, `${portals.connected} of ${portals.total} portals connected`), t(`${portals.published} inmueble${portals.published === 1 ? "" : "s"} en portales`, `${portals.published} propert${portals.published === 1 ? "y" : "ies"} on portals`), portals.feed ? t("Feed activo", "Feed on") : t("Sin feed", "No feed")],
    },
    {
      href: "/panel/ajustes/correo", icon: IcMail, title: t("Correo de la agencia", "Agency email"),
      text: t("Conecta Gmail o Google Workspace: el agente lee a los interesados de los portales y crea cada oportunidad.", "Connect Gmail or Google Workspace: the agent reads portal enquiries and creates each opportunity."),
      meta: [mail ? t(`${mail} bandeja${mail === 1 ? "" : "s"} conectada${mail === 1 ? "" : "s"}`, `${mail} inbox${mail === 1 ? "" : "es"} connected`) : t("Sin conectar", "Not connected")],
    },
    {
      href: "/panel/ajustes/avisos", icon: IcBell, title: t("Avisos", "Alerts"),
      text: t("Caducidades, alertas bloqueantes, plazos y lo que prepare la IA, en el panel y en tu móvil u ordenador.", "Expiry dates, blocking alerts, deadlines and what the AI prepares, in the dashboard and on your phone or computer."),
      meta: [t(`${prefs.kinds.length} de ${Object.keys(NOTIF_KINDS).length} tipos activados`, `${prefs.kinds.length} of ${Object.keys(NOTIF_KINDS).length} types on`), devices ? t(`${devices} dispositivo${devices === 1 ? "" : "s"} con avisos`, `${devices} device${devices === 1 ? "" : "s"} with alerts`) : t("Sin avisos en el móvil", "No alerts on your phone")],
    },
    {
      href: "/panel/ajustes/reglas", icon: IcAgent, title: t("Reglas de la IA", "AI rules"),
      text: t("Qué hace sola cada IA, qué te deja preparado para aprobar y qué decide siempre una persona.", "What each AI does on its own, what it prepares for your approval and what a person always decides."),
      meta: [t(`${rules.filter((r) => r.mode === "sola").length} solas`, `${rules.filter((r) => r.mode === "sola").length} on their own`), t(`${rules.filter((r) => r.mode === "propuesta").length} con tu aprobación`, `${rules.filter((r) => r.mode === "propuesta").length} with your approval`), t(`${rules.filter((r) => r.mode === "persona").length} siempre una persona`, `${rules.filter((r) => r.mode === "persona").length} always a person`)],
    },
    {
      href: "/panel/ajustes/marca", icon: IcBrush, title: t("Marca y datos legales", "Branding and legal details"),
      text: t("Nombre, logotipo y colores de los informes que compartes, y la razón social y el NIF para los trámites.", "Name, logo and colours of the reports you share, and the legal name and tax ID for procedures."),
      meta: [m.agency.legal_name ? t("Datos legales completos", "Legal details complete") : t("Faltan los datos legales", "Legal details missing")],
    },
    {
      href: "/panel/ajustes/marca#api", icon: IcUpload, title: t("Integración con tu CRM", "Integration with your CRM"),
      text: t("Claves de API para que tu CRM envíe los inmuebles y reciba el informe y las alertas.", "API keys so your CRM sends properties and receives the report and alerts."),
      meta: [t(`${keys ?? 0} clave${keys === 1 ? "" : "s"} activa${keys === 1 ? "" : "s"}`, `${keys ?? 0} active key${keys === 1 ? "" : "s"}`)],
    },
    {
      href: "/panel/equipo", icon: IcUsers, title: t("Equipo", "Team"),
      text: t("Quién tiene acceso, con qué rol, e invitaciones.", "Who has access, with which role, and invitations."),
      meta: [t(`${members ?? 0} miembro${members === 1 ? "" : "s"}`, `${members ?? 0} member${members === 1 ? "" : "s"}`)],
    },
    ...(canManage(m) ? [{
      href: "/panel/ajustes/registro", icon: IcShield, title: t("Registro de actividad", "Activity log"),
      text: t("Quién hizo qué y cuándo: el equipo, la IA y los envíos. No se puede editar ni borrar.", "Who did what and when: the team, the AI and what was sent. It can't be edited or deleted."),
      meta: [t("Solo administradores", "Admins only")],
    }] : []),
  ];
  return (
    <PanelShell m={m} current="/panel/ajustes">
      <div className="set-grid">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className={`dcard set-card${c.main ? " main" : ""}`}>
            <span className="set-ic"><c.icon size={22} /></span>
            <span className="set-body">
              <b>{c.title}</b>
              <span>{c.text}</span>
              <span className="set-meta">{c.meta.map((x) => <i key={x}>{x}</i>)}</span>
            </span>
            <IcChevron size={18} />
          </Link>
        ))}
      </div>
    </PanelShell>
  );
}

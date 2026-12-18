import { Suspense } from "react";
import { after } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import { AppChrome } from "@/components/panel/AppChrome";
import { agencyAccess } from "@/lib/accounts-core";
import { getT } from "@/i18n/server";
import { isSuperadmin } from "@/lib/backoffice/server";
import { maybeSyncAgency, unreadCount } from "@/lib/agency/notify";
import { kickQueue } from "@/lib/jobs/all";
import { inboxCount } from "@/lib/messaging/service";

export const dynamic = "force-dynamic";

/** Armazón común del panel de la agencia. Las páginas comprueban también la pertenencia (la caché evita repetir consultas). */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMembership("/panel");
  const db = createAdminClient();
  const count = async (f?: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => (await (f ? f(base()) : base())).count ?? 0;
  const base = () => db.from("agency_assets").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id);
  const [assets, red, pending, superadmin, unread, agentRuns, agentsOn, agentState, inbox] = await Promise.all([
    count(),
    count((q) => q.eq("alert_level", "red")),
    count((q) => q.in("report_status", ["pendiente", "generando"])),
    isSuperadmin(m.userId),
    unreadCount(m.userId),
    db.from("agency_agent_runs").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).eq("status", "propuesta").then((r) => r.count ?? 0),
    db.from("agency_agents").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).eq("enabled", true).then((r) => r.count ?? 0),
    db.from("agency_agent_state").select("paused, paused_reason").eq("agency_id", m.agency.id).maybeSingle().then((r) => r.data),
    inboxCount(m.agency.id).catch(() => 0),
  ]);
  // Revisa si hay avisos nuevos después de responder (como mucho cada 5 minutos por agencia).
  after(() => maybeSyncAgency(m.agency.id));
  // Envíos programados y recordatorios que ya tocan (como mucho una vez por minuto).
  kickQueue();
  // Aviso de la prueba gratuita: días que quedan y activos usados, o solo lectura si ha terminado.
  const access = agencyAccess(m.agency);
  const t = await getT();
  const trialNotice = access.plan !== "prueba" ? null
    : access.expired ? { level: "red" as const, text: t("La prueba gratuita ha terminado: el panel está en solo lectura. Elige un plan para seguir trabajando.", "The free trial has ended: the dashboard is read-only. Choose a plan to keep working.") }
    : { level: "info" as const, text: t(`Prueba gratuita: ${access.daysLeft === 1 ? "queda 1 día" : `quedan ${access.daysLeft} días`} · ${assets} de ${access.assetLimit} inmuebles activos.`, `Free trial: ${access.daysLeft === 1 ? "1 day left" : `${access.daysLeft} days left`} · ${assets} of ${access.assetLimit} active properties.`) };
  // Rol de Lectura: se dice arriba, para que nadie se encuentre con un «sin permiso» por sorpresa.
  const readOnly = m.role === "viewer" ? { level: "info" as const, text: t("Tienes acceso de Lectura: puedes verlo todo, pero no cambiar nada. Para preparar o aprobar, pide otro rol a un administrador.", "You have Read-only access: you can see everything but not change anything. To prepare or approve, ask an admin for another role.") } : null;
  const notice = trialNotice?.level === "red" ? trialNotice : readOnly ?? trialNotice;
  return (
    <Suspense>
      <AppChrome agency={m.agency} user={{ email: m.email, role: m.role }} counts={{ assets, red, pending, agentRuns, inbox }} agents={agentsOn ? { paused: !!agentState?.paused, reason: agentState?.paused_reason ?? null } : null} notice={notice} superadmin={superadmin} unread={unread}>{children}</AppChrome>
    </Suspense>
  );
}

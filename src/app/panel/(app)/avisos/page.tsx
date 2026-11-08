import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { listNotifications, unreadCount } from "@/lib/agency/notify";
import { markAllReadAction } from "@/app/panel/notify-actions";
import { PanelShell } from "@/components/panel/PanelShell";
import { NotificationList } from "@/components/panel/NotificationList";
import { EmptyState } from "@/components/panel/States";
import { IcBell } from "@/components/panel/Icons";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { madridDay } from "@/lib/time";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Alerts" : "Avisos", robots: { index: false } };
}

/** «Hoy» y «ayer» en Madrid. */
function recentDays() {
  return { today: madridDay(), yesterday: madridDay(new Date(Date.now() - 86_400_000)) };
}

/** Centro de avisos: todo lo que Urbalens te ha avisado, por días. */
export default async function AlertsPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const m = await requireMembership("/panel/avisos");
  const lang = await getLang();
  const t = makeT(lang);
  const onlyUnread = (await searchParams).ver === "sin-leer";
  const [items, unread] = await Promise.all([listNotifications(m.userId, { limit: 200, unread: onlyUnread }), unreadCount(m.userId)]);

  const { today, yesterday } = recentDays();
  const dayLabel = (d: string) => d === today ? t("Hoy", "Today") : d === yesterday ? t("Ayer", "Yesterday") : new Date(`${d}T12:00:00Z`).toLocaleDateString(locale(lang), { weekday: "long", day: "numeric", month: "long" });
  const groups = new Map<string, typeof items>();
  for (const n of items) { const d = madridDay(n.created_at); groups.set(d, [...(groups.get(d) ?? []), n]); }

  return (
    <PanelShell m={m} current="/panel/avisos" actions={<>
      {unread > 0 && <form action={markAllReadAction}><button className="btn ghost" type="submit">{t("Marcar todo como leído", "Mark all as read")}</button></form>}
      <Link className="btn ghost" href="/panel/ajustes/avisos">{t("Ajustes de avisos", "Alert settings")}</Link>
    </>}>
      <div className="bo-bar">
        <div className="auto-tabs" role="tablist" aria-label={t("Filtrar avisos", "Filter alerts")}>
          <Link href="/panel/avisos" role="tab" aria-selected={!onlyUnread} className="bo-tab">{t("Todos", "All")}</Link>
          <Link href="/panel/avisos?ver=sin-leer" role="tab" aria-selected={onlyUnread} className="bo-tab">{t(`Sin leer (${unread})`, `Unread (${unread})`)}</Link>
        </div>
      </div>
      {items.length ? [...groups].map(([day, list]) => (
        <section key={day}>
          <h2 className="nb-day">{dayLabel(day)}</h2>
          <NotificationList items={list} />
        </section>
      )) : (
        <EmptyState icon={<IcBell size={24} />} title={onlyUnread ? t("Estás al día", "You're all caught up") : t("Aún no hay avisos", "No alerts yet")}
          text={t("Te avisaremos aquí, y en tu móvil u ordenador si lo activas, de las caducidades, las alertas bloqueantes, los plazos legales, los documentos rechazados, lo que prepare la IA y la agenda del día.", "We'll let you know here, and on your phone or computer if you turn it on, about expiry dates, blocking alerts, legal deadlines, rejected documents, what the AI prepares and the day's agenda.")}
          actions={[[t("Activar en este dispositivo", "Turn on for this device"), "/panel/ajustes/avisos"]]} />
      )}
    </PanelShell>
  );
}

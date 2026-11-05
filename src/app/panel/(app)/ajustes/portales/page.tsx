import type { Metadata } from "next";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { portalAssets, portalConnections } from "@/lib/agency/portals";
import { PortalSettings } from "@/components/panel/PortalSettings";
import { tr } from "@/i18n/dict";
import { getLang } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Portals" : "Portales", robots: { index: false } };
}

/** Ajustes · Portales: conexión con cada portal (claves de API o URL del feed). */
export default async function PortalsPage() {
  const m = await requireMembership("/panel/ajustes/portales");
  const lang = await getLang();
  const h = await headers();
  const site = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const [{ data: ag }, items, connections] = await Promise.all([
    createAdminClient().from("agencies").select("feed_token").eq("id", m.agency.id).single(),
    portalAssets(m.agency.id),
    portalConnections(m.agency.id),
  ]);
  const feedUrl = ag?.feed_token ? `${site}/api/feed/${ag.feed_token}/kyero.xml` : null;
  const incomplete = items.filter((x) => x.missing.length).map((x) => ({ id: x.a.id, label: x.a.title || x.a.address || x.a.id, missing: x.missing.map((y) => tr(y, lang)) }));
  return (
    <PanelShell m={m} current="/panel/ajustes/portales" back>
      <div style={{ maxWidth: 900 }}>
        <PortalSettings feedUrl={feedUrl} admin={canManage(m)} inFeed={items.length - incomplete.length} incomplete={incomplete} connections={connections} />
      </div>
    </PanelShell>
  );
}

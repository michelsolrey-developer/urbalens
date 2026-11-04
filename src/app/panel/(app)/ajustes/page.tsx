import type { Metadata } from "next";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { AgencyForm, ApiKeyForm } from "@/components/panel/Forms";
import { LegalForm } from "@/components/panel/Representation";
import { revokeApiKeyAction } from "@/app/panel/actions";
import { portalAssets, portalConnections } from "@/lib/agency/portals";
import { PortalSettings } from "@/components/panel/PortalSettings";
import { tr } from "@/i18n/dict";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Brand and integration" : "Marca e integración", robots: { index: false } };
}

export default async function SettingsPage() {
  const m = await requireMembership("/panel/ajustes");
  const lang = await getLang();
  const t = makeT(lang);
  const { data: keys } = await createAdminClient().from("agency_api_keys").select("id, name, prefix, created_at, last_used_at, revoked_at").eq("agency_id", m.agency.id).order("created_at", { ascending: false });
  const h = await headers();
  const site = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const admin = canManage(m);
  const [{ data: ag }, items, connections] = await Promise.all([
    createAdminClient().from("agencies").select("feed_token").eq("id", m.agency.id).single(),
    portalAssets(m.agency.id),
    portalConnections(m.agency.id),
  ]);
  const feedUrl = ag?.feed_token ? `${site}/api/feed/${ag.feed_token}/kyero.xml` : null;
  const incomplete = items.filter((x) => x.missing.length).map((x) => ({ id: x.a.id, label: x.a.title || x.a.address || x.a.id, missing: x.missing.map((y) => tr(y, lang)) }));
  return (
    <PanelShell m={m} current="/panel/ajustes">
      <div className="stack" style={{ maxWidth: 900 }}>
        <h2 style={{ margin: 0 }}>{t("Marca", "Branding")}</h2>
        {admin ? <AgencyForm mode="ajustes" defaults={m.agency} /> : <p className="muted">{t("Solo los administradores pueden cambiar la marca.", "Only admins can change the branding.")}</p>}
        {admin && <LegalForm legalName={m.agency.legal_name} taxId={m.agency.tax_id} />}

        <PortalSettings feedUrl={feedUrl} admin={admin} inFeed={items.length - incomplete.length} incomplete={incomplete} connections={connections} />

        <h2 id="api" style={{ margin: "18px 0 0" }}>{t("Integración con tu CRM", "Integration with your CRM")}</h2>
        <p style={{ margin: 0 }}>{t("Urbalens no sustituye a tu CRM: se conecta a él. Con una clave de API, el CRM envía cada inmueble nuevo y recibe el enlace del informe y sus alertas.", "Urbalens doesn't replace your CRM: it connects to it. With an API key, the CRM sends each new property and receives the report link and its alerts.")}</p>
        {admin && <ApiKeyForm />}
        {!!keys?.length && (
          <ul className="doclist">{keys.map((k) => (
            <li key={k.id}>
              <div><b>{k.name}</b> <span className="muted" style={{ fontFamily: "var(--f-mono)", fontSize: 13 }}>{k.prefix}…</span>
                <div className="muted t-13">{t("Creada", "Created")} {new Date(k.created_at).toLocaleDateString(locale(lang))}{k.last_used_at ? ` · ${t("último uso", "last used")} ${new Date(k.last_used_at).toLocaleString(locale(lang))}` : t(" · sin usar", " · never used")}{k.revoked_at ? t(" · revocada", " · revoked") : ""}</div></div>
              {admin && !k.revoked_at && <form action={revokeApiKeyAction}><input type="hidden" name="id" value={k.id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>{t("Revocar", "Revoke")}</button></form>}
            </li>
          ))}</ul>
        )}
        <div className="card" style={{ padding: 18 }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>{t("Referencia rápida", "Quick reference")}</div>
          <pre style={{ margin: 0, overflowX: "auto", fontFamily: "var(--f-mono)", fontSize: 13, lineHeight: 1.6 }}>{`# ${t("Alta o actualización de un inmueble (por su referencia en el CRM)", "Create or update a property (by its CRM reference)")}
curl -X POST ${site}/api/v1/assets \\
  -H "Authorization: Bearer ul_…" -H "Content-Type: application/json" \\
  -d '{"external_ref":"A-1024","address":"Carrer de Verdi 34, Barcelona","floor":"3","door":"1","operation":"venta","price":390000,"m2":75}'

# ${t("Estado, alertas y enlace del informe", "Status, alerts and report link")}
curl ${site}/api/v1/assets/A-1024 -H "Authorization: Bearer ul_…"

# ${t("Toda la cartera", "The whole portfolio")}
curl ${site}/api/v1/assets -H "Authorization: Bearer ul_…"`}</pre>
        </div>
      </div>
    </PanelShell>
  );
}

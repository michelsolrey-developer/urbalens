import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { LEAD_STATUS } from "@/lib/agency/crm";
import { PanelShell } from "@/components/panel/PanelShell";
import { LeadForm } from "@/components/panel/CrmForms";
import { searchLeadIds } from "@/lib/agency/search";
import { LeadBoard } from "@/components/panel/LeadBoard";
import { eur } from "@/lib/format";
import { AGE_BUCKETS } from "@/lib/agency/analytics-core";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Opportunities" : "Oportunidades", robots: { index: false } };
}

const KIND: Record<string, [string, string]> = { comprador: ["Comprar", "Buy"], inquilino: ["Alquilar", "Rent"], propietario: ["Captación", "Acquisition"] };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ nuevo?: string; tipo?: string; antiguedad?: string; q?: string }> }) {
  const m = await requireMembership("/panel/leads");
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const db = createAdminClient();
  let q = db.from("agency_leads").select("id, kind, status, budget, zone, needs, source, lost_reason, updated_at, agency_contacts(id, full_name, phone, email), agency_assets(id, address, title)").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(300);
  if (sp.tipo) q = q.eq("kind", sp.tipo);
  if (sp.q?.trim()) { const { ids } = await searchLeadIds(m.agency.id, sp.q); q = q.in("id", ids.length ? ids.slice(0, 300) : ["00000000-0000-0000-0000-000000000000"]); }
  // Desde la analítica: oportunidades activas que llevan cierto tiempo en su etapa.
  const ageI = AGE_BUCKETS.findIndex((b) => b.key === sp.antiguedad);
  const age = ageI >= 0 ? AGE_BUCKETS[ageI] : null;
  if (age) {
    // Componente de servidor: se ejecuta una vez por petición.
    // eslint-disable-next-line react-hooks/purity
    const day = 86_400_000, now = Date.now();
    q = q.in("status", ["nuevo", "contactado", "visita", "oferta"]).order("stage_changed_at", { ascending: true });
    if (Number.isFinite(age.maxDays)) q = q.gte("stage_changed_at", new Date(now - age.maxDays * day).toISOString());
    if (ageI > 0) q = q.lt("stage_changed_at", new Date(now - AGE_BUCKETS[ageI - 1].maxDays * day).toISOString());
  }
  const [{ data: leads }, { data: contacts }, { data: assets }] = await Promise.all([
    q,
    sp.nuevo ? db.from("agency_contacts").select("id, full_name, email").eq("agency_id", m.agency.id).order("full_name").limit(500) : Promise.resolve({ data: [] as { id: string; full_name: string; email: string | null }[] }),
    sp.nuevo ? db.from("agency_assets").select("id, address, title").eq("agency_id", m.agency.id).order("created_at", { ascending: false }).limit(500) : Promise.resolve({ data: [] as { id: string; address: string | null; title: string | null }[] }),
  ]);
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x);
  return (
    <PanelShell m={m} current="/panel/leads" title={t("Oportunidades", "Opportunities")} sub={t("Interesados en comprar o alquilar y propietarios en captación, de la primera llamada a la firma.", "People looking to buy or rent and owners you are winning over, from first call to signing.")} actions={<Link className="btn acc" href="?nuevo=1">{t("Nueva oportunidad", "New opportunity")}</Link>}>
      {sp.nuevo && <div style={{ maxWidth: 820, marginBottom: 16 }}><LeadForm contacts={(contacts ?? []).map((c) => ({ id: c.id, label: [c.full_name, c.email].filter(Boolean).join(" · ") }))} assets={(assets ?? []).map((a) => ({ id: a.id, label: a.title || a.address || a.id }))} /></div>}
      <form className="crm-filter" role="search">
        <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder={t("Buscar por nombre, teléfono, zona, inmueble o lo que busca", "Search by name, phone, area, property or what they want")} aria-label={t("Buscar oportunidades", "Search opportunities")} style={{ flex: "1 1 280px" }} />
        {sp.tipo && <input type="hidden" name="tipo" value={sp.tipo} />}
        <button className="btn ghost" type="submit">{t("Buscar", "Search")}</button>
        {sp.q && <Link href={sp.tipo ? `?tipo=${sp.tipo}` : "?"} className="as-link">{t("Quitar búsqueda", "Clear search")}</Link>}
      </form>
      <div className="crm-filter">
        {[["", t("Todas", "All")], ["comprador", t("Comprar", "Buy")], ["inquilino", t("Alquilar", "Rent")], ["propietario", t("Captación", "Acquisition")]].map(([k, n]) => <Link key={k} href={`?${new URLSearchParams({ ...(k ? { tipo: k } : {}), ...(age ? { antiguedad: age.key } : {}), ...(sp.q ? { q: sp.q } : {}) })}`} className={`chip${(sp.tipo ?? "") === k ? " ok" : ""}`}>{n}</Link>)}
        {age && <Link href={sp.tipo ? `?tipo=${sp.tipo}` : "?"} className="chip warn" aria-label={t("Quitar el filtro de antigüedad", "Clear the age filter")}>{t("En su etapa", "In stage for")}: {tr(age.label, lang)} ×</Link>}
        <span className="muted t-13">{t("Las oportunidades de tu web o de portales entran solas con la API", "Opportunities from your website or portals come in automatically via the API")} (<code>POST /api/v1/leads</code>).</span>
      </div>
      <LeadBoard stages={LEAD_STATUS} initial={(leads ?? []).map((l) => {
        const c = one(l.agency_contacts) as { id: string; full_name: string } | null;
        const a = one(l.agency_assets) as { id: string; address: string | null; title: string | null } | null;
        return {
          id: l.id, status: l.status, kindLabel: KIND[l.kind] ? t(...KIND[l.kind]) : l.kind, source: l.source,
          contact: c ? { id: c.id, name: c.full_name } : null, asset: a ? { id: a.id, label: a.title || a.address || t("Inmueble", "Property") } : null,
          meta: [l.budget ? eur(Number(l.budget), lang) : null, l.zone].filter(Boolean).join(" · "), needs: l.needs, lostReason: l.lost_reason,
        };
      })} />
    </PanelShell>
  );
}

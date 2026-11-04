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

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Oportunidades", robots: { index: false } };

const KIND: Record<string, string> = { comprador: "Comprar", inquilino: "Alquilar", propietario: "Captación" };

export default async function LeadsPage({ searchParams }: { searchParams: Promise<{ nuevo?: string; tipo?: string; antiguedad?: string; q?: string }> }) {
  const m = await requireMembership("/panel/leads");
  const sp = await searchParams;
  const db = createAdminClient();
  let q = db.from("agency_leads").select("id, kind, status, budget, zone, needs, source, lost_reason, updated_at, agency_contacts(id, full_name, phone, email), agency_assets(id, address, title)").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(300);
  if (sp.tipo) q = q.eq("kind", sp.tipo);
  if (sp.q?.trim()) { const { ids } = await searchLeadIds(m.agency.id, sp.q); q = q.in("id", ids.length ? ids.slice(0, 300) : ["00000000-0000-0000-0000-000000000000"]); }
  // Desde la analítica: oportunidades activas que llevan cierto tiempo en su etapa.
  const ageI = AGE_BUCKETS.findIndex((b) => b.key === sp.antiguedad);
  const age = ageI >= 0 ? AGE_BUCKETS[ageI] : null;
  if (age) {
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
    <PanelShell m={m} current="/panel/leads" title="Oportunidades" sub="Interesados en comprar o alquilar y propietarios en captación, de la primera llamada a la firma." actions={<Link className="btn acc" href="?nuevo=1">Nueva oportunidad</Link>}>
      {sp.nuevo && <div style={{ maxWidth: 820, marginBottom: 16 }}><LeadForm contacts={(contacts ?? []).map((c) => ({ id: c.id, label: [c.full_name, c.email].filter(Boolean).join(" · ") }))} assets={(assets ?? []).map((a) => ({ id: a.id, label: a.title || a.address || a.id }))} /></div>}
      <form className="crm-filter" role="search">
        <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por nombre, teléfono, zona, inmueble o lo que busca" aria-label="Buscar oportunidades" style={{ flex: "1 1 280px" }} />
        {sp.tipo && <input type="hidden" name="tipo" value={sp.tipo} />}
        <button className="btn ghost" type="submit">Buscar</button>
        {sp.q && <Link href={sp.tipo ? `?tipo=${sp.tipo}` : "?"} className="as-link">Quitar búsqueda</Link>}
      </form>
      <div className="crm-filter">
        {[["", "Todas"], ["comprador", "Comprar"], ["inquilino", "Alquilar"], ["propietario", "Captación"]].map(([k, n]) => <Link key={k} href={`?${new URLSearchParams({ ...(k ? { tipo: k } : {}), ...(age ? { antiguedad: age.key } : {}), ...(sp.q ? { q: sp.q } : {}) })}`} className={`chip${(sp.tipo ?? "") === k ? " ok" : ""}`}>{n}</Link>)}
        {age && <Link href={sp.tipo ? `?tipo=${sp.tipo}` : "?"} className="chip warn" aria-label="Quitar el filtro de antigüedad">En su etapa: {age.label} ×</Link>}
        <span className="muted" style={{ fontSize: 13 }}>Las oportunidades de tu web o de portales entran solas con la API (<code>POST /api/v1/leads</code>).</span>
      </div>
      <LeadBoard stages={LEAD_STATUS} initial={(leads ?? []).map((l) => {
        const c = one(l.agency_contacts) as { id: string; full_name: string } | null;
        const a = one(l.agency_assets) as { id: string; address: string | null; title: string | null } | null;
        return {
          id: l.id, status: l.status, kindLabel: KIND[l.kind] ?? l.kind, source: l.source,
          contact: c ? { id: c.id, name: c.full_name } : null, asset: a ? { id: a.id, label: a.title || a.address || "Inmueble" } : null,
          meta: [l.budget ? eur(Number(l.budget)) : null, l.zone].filter(Boolean).join(" · "), needs: l.needs, lostReason: l.lost_reason,
        };
      })} />
    </PanelShell>
  );
}

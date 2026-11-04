import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { searchContactIds } from "@/lib/agency/search";
import { createAdminClient } from "@/lib/supabase/admin";
import { PanelShell } from "@/components/panel/PanelShell";
import { ContactForm } from "@/components/panel/CrmForms";
import { ROLE_LABEL, type ContactRole } from "@/lib/agency/crm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contactos", robots: { index: false } };

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ q?: string; rol?: string; nuevo?: string; suprimido?: string }> }) {
  const m = await requireMembership("/panel/contactos");
  const sp = await searchParams;
  const db = createAdminClient();
  let q = db.from("agency_contacts").select("id, full_name, email, phone, roles, marketing_consent, updated_at").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(200);
  // Búsqueda común: nombre, email, teléfono, notas, inmuebles vinculados y zona o necesidades de sus oportunidades.
  if (sp.q?.trim()) { const { ids } = await searchContactIds(m.agency.id, sp.q); q = q.in("id", ids.length ? ids.slice(0, 500) : ["00000000-0000-0000-0000-000000000000"]); }
  if (sp.rol) q = q.contains("roles", [sp.rol]);
  const { data: contacts } = await q;
  return (
    <PanelShell m={m} current="/panel/contactos" title="Contactos" sub="Propietarios, compradores e inquilinos de tu agencia, sin duplicados." actions={<Link className="btn acc" href="?nuevo=1">Nuevo contacto</Link>}>
      {sp.suprimido && <p className="ok-msg" role="status">Contacto suprimido.</p>}
      {sp.nuevo && <div style={{ maxWidth: 820, marginBottom: 16 }}><ContactForm /></div>}
      <form className="crm-filter" role="search">
        <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por nombre, teléfono, email, inmueble o zona" aria-label="Buscar contactos" />
        <select className="input" name="rol" defaultValue={sp.rol ?? ""} aria-label="Papel"><option value="">Todos</option>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <button className="btn ghost" type="submit">Filtrar</button>
      </form>
      {contacts?.length ? (
        <div className="card crm-table-wrap">
          <table className="crm-table">
            <thead><tr><th>Nombre</th><th>Contacto</th><th>Papel</th><th>Comunicaciones</th><th>Actualizado</th></tr></thead>
            <tbody>{contacts.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/panel/contactos/${c.id}`}><b>{c.full_name}</b></Link></td>
                <td className="muted">{[c.email, c.phone].filter(Boolean).join(" · ") || "—"}</td>
                <td>{(c.roles as ContactRole[]).map((r) => <span key={r} className="chip" style={{ marginRight: 4 }}>{ROLE_LABEL[r]}</span>)}</td>
                <td>{c.marketing_consent ? <span className="chip ok"><i />Acepta</span> : <span className="muted">No</span>}</td>
                <td className="muted">{new Date(c.updated_at).toLocaleDateString("es-ES")}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : <div className="card" style={{ padding: 22 }}><p style={{ margin: 0 }}>{sp.q || sp.rol ? "Ningún contacto coincide." : "Aún no hay contactos."} <Link href="?nuevo=1">Crea uno</Link> o <Link href="/panel/importar">impórtalos de tu CRM</Link>.</p></div>}
    </PanelShell>
  );
}

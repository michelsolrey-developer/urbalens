import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { searchContactIds } from "@/lib/agency/search";
import { createAdminClient } from "@/lib/supabase/admin";
import { PanelShell } from "@/components/panel/PanelShell";
import { EmptyState } from "@/components/panel/States";
import { IcContacts, IcSearch } from "@/components/panel/Icons";
import { ContactForm } from "@/components/panel/CrmForms";
import { ROLE_LABEL, type ContactRole } from "@/lib/agency/crm";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Contacts" : "Contactos", robots: { index: false } };
}

export default async function ContactsPage({ searchParams }: { searchParams: Promise<{ q?: string; rol?: string; nuevo?: string; suprimido?: string }> }) {
  const m = await requireMembership("/panel/contactos");
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const db = createAdminClient();
  let q = db.from("agency_contacts").select("id, full_name, email, phone, roles, marketing_consent, updated_at").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(200);
  // Búsqueda común: nombre, email, teléfono, notas, inmuebles vinculados y zona o necesidades de sus oportunidades.
  if (sp.q?.trim()) { const { ids } = await searchContactIds(m.agency.id, sp.q); q = q.in("id", ids.length ? ids.slice(0, 500) : ["00000000-0000-0000-0000-000000000000"]); }
  if (sp.rol) q = q.contains("roles", [sp.rol]);
  const { data: contacts } = await q;
  return (
    <PanelShell m={m} current="/panel/contactos" title={t("Contactos", "Contacts")} sub={t("Propietarios, compradores e inquilinos de tu agencia, sin duplicados.", "Your agency's owners, buyers and tenants, without duplicates.")} actions={<Link className="btn acc" href="?nuevo=1">{t("Nuevo contacto", "New contact")}</Link>}>
      {sp.suprimido && <p className="ok-msg" role="status">{t("Contacto suprimido.", "Contact deleted.")}</p>}
      {sp.nuevo && <div style={{ maxWidth: 820, marginBottom: 16 }}><ContactForm /></div>}
      <form className="crm-filter" role="search">
        <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder={t("Buscar por nombre, teléfono, email, inmueble o zona", "Search by name, phone, email, property or area")} aria-label={t("Buscar contactos", "Search contacts")} />
        <select className="input" name="rol" defaultValue={sp.rol ?? ""} aria-label={t("Papel", "Role")}><option value="">{t("Todos", "All")}</option>{Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{tr(v, lang)}</option>)}</select>
        <button className="btn ghost" type="submit">{t("Filtrar", "Filter")}</button>
      </form>
      {contacts?.length ? (
        <div className="card crm-table-wrap">
          <table className="crm-table stack">
            <thead><tr><th>{t("Nombre", "Name")}</th><th>{t("Contacto", "Contact")}</th><th>{t("Papel", "Role")}</th><th>{t("Comunicaciones", "Marketing")}</th><th>{t("Actualizado", "Updated")}</th></tr></thead>
            <tbody>{contacts.map((c) => (
              <tr key={c.id}>
                <td><Link href={`/panel/contactos/${c.id}`}><b>{c.full_name}</b></Link></td>
                <td className="muted">{c.email || c.phone ? <>{c.email && <span className="ct-mail">{c.email}</span>}{c.email && c.phone && " · "}{c.phone && <span className="nowrap">{c.phone}</span>}</> : "—"}</td>
                <td>{(c.roles as ContactRole[]).map((r) => <span key={r} className="chip" style={{ marginRight: 4 }}>{tr(ROLE_LABEL[r], lang)}</span>)}</td>
                <td>{c.marketing_consent ? <span className="chip ok"><i />{t("Acepta", "Opted in")}</span> : <span className="muted">{t("No", "No")}</span>}</td>
                <td className="muted">{new Date(c.updated_at).toLocaleDateString(locale(lang))}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      ) : sp.q || sp.rol
        ? <EmptyState icon={<IcSearch size={24} />} title={t("Ningún contacto coincide", "No contact matches")} text={t("Prueba con otro nombre, teléfono o papel.", "Try another name, phone or role.")} actions={[[t("Quitar filtros", "Clear filters"), "/panel/contactos"]]} />
        : <EmptyState icon={<IcContacts size={24} />} title={t("Aún no hay contactos", "No contacts yet")} text={t("Propietarios, compradores e inquilinos con sus datos, consentimientos y oportunidades, sin duplicados.", "Owners, buyers and tenants with their details, consents and opportunities, without duplicates.")} actions={[[t("Crear contacto", "Create contact"), "/panel/contactos?nuevo=1"], [t("Importar del CRM", "Import from CRM"), "/panel/importar"]]} />}
    </PanelShell>
  );
}

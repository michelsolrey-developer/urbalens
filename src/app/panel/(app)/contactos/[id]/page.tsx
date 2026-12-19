import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { notFound } from "next/navigation";
import { canManage, requireMembership } from "@/lib/agency/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { getContact, ROLE_LABEL, type ContactRole } from "@/lib/agency/crm";
import { PanelShell } from "@/components/panel/PanelShell";
import { ActivityForm, ContactForm, DeleteContactForm } from "@/components/panel/CrmForms";
import { LeadAccordion } from "@/components/panel/LeadDetails";
import { Timeline } from "@/components/panel/Timeline";
import type { ActivityItem } from "@/lib/agency/activity";
import { eur } from "@/lib/format";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Contact" : "Contacto", robots: { index: false } };
}

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMembership(`/panel/contactos/${id}`);
  const lang = await getLang();
  const t = makeT(lang);
  const c = await getContact(m, id);
  if (!c) notFound();
  const db = createAdminClient();
  const [{ data: links }, { data: leads }, { data: acts }] = await Promise.all([
    db.from("agency_asset_contacts").select("role, agency_assets(id, address, title, operation)").eq("agency_id", m.agency.id).eq("contact_id", id),
    db.from("agency_leads").select("id, kind, status, budget, zone, needs, created_at, agency_assets(id, address, title)").eq("agency_id", m.agency.id).eq("contact_id", id).order("created_at", { ascending: false }),
    db.from("agency_activities").select("id, kind, body, due_at, done_at, actor, section, created_at").eq("agency_id", m.agency.id).eq("contact_id", id).order("created_at", { ascending: false }).limit(80),
  ]);
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x);
  return (
    <PanelShell m={m} current="" title={c.full_name} sub={(c.roles as ContactRole[]).map((r) => tr(ROLE_LABEL[r], lang)).join(" · ") || t("Contacto", "Contact")} actions={<a className="btn ghost" href={`/api/panel/contactos/${id}/export`}>{t("Exportar datos (RGPD)", "Export data (GDPR)")}</a>}>
      <p style={{ margin: "0 0 12px" }}><Link href="/panel/contactos">{t("← Contactos", "← Contacts")}</Link></p>
      <div className="two">
        <div className="stack">
          <ContactForm defaults={{ ...c, roles: c.roles as string[] }} />
          {canManage(m) && (
            <section className="card stack" style={{ padding: 18 }}>
              <h2 style={{ margin: 0 }}>{t("Derechos del interesado", "Data subject rights")}</h2>
              <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("Acceso y portabilidad: «Exportar datos» descarga todo lo que guardamos de esta persona. Supresión: borra el contacto salvo que sea parte de un contrato validado (obligación legal de conservación).", "Access and portability: «Export data» downloads everything we store about this person. Erasure: deletes the contact unless they are party to a validated contract (legal retention obligation).")}</p>
              <DeleteContactForm id={c.id} />
            </section>
          )}
        </div>
        <div className="stack">
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ margin: "0 0 10px" }}>{t("Inmuebles", "Properties")}</h2>
            {links?.length ? <ul className="doclist">{links.map((l, i) => { const a = one(l.agency_assets) as { id: string; address: string | null; title: string | null } | null; return a && <li key={i}><Link href={`/panel/inmuebles/${a.id}`}>{a.title || a.address}</Link><span className="chip">{tr(ROLE_LABEL[l.role as ContactRole], lang)}</span></li>; })}</ul> : <p className="muted" style={{ margin: 0 }}>{t("Sin inmuebles vinculados.", "No linked properties.")}</p>}
          </section>
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ margin: "0 0 10px" }}>{t("Oportunidades", "Opportunities")}</h2>
            {leads?.length ? <LeadAccordion leads={leads.map((l) => { const a = one(l.agency_assets) as { id: string; address: string | null; title: string | null } | null; return { id: l.id, kind: l.kind, status: l.status, asset: a ? a.title || a.address : null, summary: [l.budget ? eur(Number(l.budget), lang) : null, l.zone, l.needs].filter(Boolean).join(" · ") }; })} /> : <p className="muted" style={{ margin: 0 }}>{t("Sin oportunidades.", "No opportunities.")} <Link href="/panel/leads?nuevo=1">{t("Crear una", "Create one")}</Link>.</p>}
          </section>
          <section className="card stack" style={{ padding: 18 }}>
            <h2 style={{ margin: 0 }}>{t("Actividad", "Activity")}</h2>
            <ActivityForm contactId={c.id} back={`/panel/contactos/${c.id}`} />
            <Timeline items={(acts ?? []) as ActivityItem[]} back={`/panel/contactos/${c.id}`} lang={lang} />
          </section>
        </div>
      </div>
    </PanelShell>
  );
}

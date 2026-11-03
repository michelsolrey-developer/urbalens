import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { canManage, requireMembership } from "@/lib/agency/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { getContact, LEAD_STATUS, ROLE_LABEL, type ContactRole } from "@/lib/agency/crm";
import { PanelShell } from "@/components/panel/PanelShell";
import { ActivityForm, ContactForm, DeleteContactForm } from "@/components/panel/CrmForms";
import { Timeline } from "@/components/panel/Timeline";
import type { ActivityItem } from "@/lib/agency/activity";
import { eur } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Contacto", robots: { index: false } };

export default async function ContactPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMembership(`/panel/contactos/${id}`);
  const c = await getContact(m, id);
  if (!c) notFound();
  const db = createAdminClient();
  const [{ data: links }, { data: leads }, { data: acts }] = await Promise.all([
    db.from("agency_asset_contacts").select("role, agency_assets(id, address, title, operation)").eq("contact_id", id),
    db.from("agency_leads").select("id, kind, status, budget, zone, needs, created_at, agency_assets(id, address, title)").eq("contact_id", id).order("created_at", { ascending: false }),
    db.from("agency_activities").select("id, kind, body, due_at, done_at, actor, section, created_at").eq("contact_id", id).order("created_at", { ascending: false }).limit(80),
  ]);
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] : x);
  return (
    <PanelShell m={m} current="" title={c.full_name} sub={(c.roles as ContactRole[]).map((r) => ROLE_LABEL[r]).join(" · ") || "Contacto"} actions={<a className="btn ghost" href={`/api/panel/contactos/${id}/export`}>Exportar datos (RGPD)</a>}>
      <p style={{ margin: "0 0 12px" }}><Link href="/panel/contactos">← Contactos</Link></p>
      <div className="two">
        <div className="stack">
          <ContactForm defaults={{ ...c, roles: c.roles as string[] }} />
          {canManage(m) && (
            <section className="card stack" style={{ padding: 18 }}>
              <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Derechos del interesado</h2>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Acceso y portabilidad: «Exportar datos» descarga todo lo que guardamos de esta persona. Supresión: borra el contacto salvo que sea parte de un contrato validado (obligación legal de conservación).</p>
              <DeleteContactForm id={c.id} />
            </section>
          )}
        </div>
        <div className="stack">
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: "0 0 10px" }}>Inmuebles</h2>
            {links?.length ? <ul className="doclist">{links.map((l, i) => { const a = one(l.agency_assets) as { id: string; address: string | null; title: string | null } | null; return a && <li key={i}><Link href={`/panel/inmuebles/${a.id}`}>{a.title || a.address}</Link><span className="chip">{ROLE_LABEL[l.role as ContactRole]}</span></li>; })}</ul> : <p className="muted" style={{ margin: 0 }}>Sin inmuebles vinculados.</p>}
          </section>
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: "0 0 10px" }}>Oportunidades</h2>
            {leads?.length ? <ul className="doclist">{leads.map((l) => { const a = one(l.agency_assets) as { id: string; address: string | null; title: string | null } | null; return (
              <li key={l.id}><div><b>{l.kind === "propietario" ? "Captación" : l.kind === "inquilino" ? "Alquilar" : "Comprar"}</b>{a ? <> · <Link href={`/panel/inmuebles/${a.id}`}>{a.title || a.address}</Link></> : null}<div className="muted" style={{ fontSize: 13 }}>{[l.budget ? eur(Number(l.budget)) : null, l.zone, l.needs].filter(Boolean).join(" · ")}</div></div><span className="chip">{LEAD_STATUS.find(([k]) => k === l.status)?.[1]}</span></li>
            ); })}</ul> : <p className="muted" style={{ margin: 0 }}>Sin oportunidades. <Link href="/panel/leads?nuevo=1">Crear una</Link>.</p>}
          </section>
          <section className="card stack" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Actividad</h2>
            <ActivityForm contactId={c.id} back={`/panel/contactos/${c.id}`} />
            <Timeline items={(acts ?? []) as ActivityItem[]} back={`/panel/contactos/${c.id}`} />
          </section>
        </div>
      </div>
    </PanelShell>
  );
}

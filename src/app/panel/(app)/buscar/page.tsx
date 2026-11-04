import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { searchAll } from "@/lib/agency/search";
import { PanelShell } from "@/components/panel/PanelShell";
import { ROLE_LABEL, type ContactRole } from "@/lib/agency/crm";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Search" : "Buscar", robots: { index: false } };
}

const KIND: Record<string, [string, string]> = { comprador: ["Comprar", "Buy"], inquilino: ["Alquilar", "Rent"], propietario: ["Captación", "Acquisition"] };
const STAGE: Record<string, string> = { nuevo: "Nuevo", contactado: "Contactado", visita: "Visita", oferta: "Oferta", ganado: "Ganado", perdido: "Perdido" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const m = await requireMembership("/panel/buscar");
  const lang = await getLang();
  const t = makeT(lang);
  const q = ((await searchParams).q ?? "").trim().slice(0, 120);
  const r = q.length >= 2 ? await searchAll(m, q, 50) : null;
  const n = r ? r.assets.total + r.contacts.total + r.leads.total : 0;
  const enc = encodeURIComponent(q);
  return (
    <PanelShell m={m} current="/panel/buscar" title={q ? t(`Resultados para «${q}»`, `Results for «${q}»`) : t("Buscar", "Search")} sub={r ? t(`${n} resultado${n === 1 ? "" : "s"} en inmuebles, contactos y oportunidades. Busca por dirección, barrio, referencia, nombre, teléfono, email o lo que necesita cada cliente.`, `${n} result${n === 1 ? "" : "s"} across properties, contacts and opportunities. Search by address, area, reference, name, phone, email or what each client needs.`) : t("Escribe al menos dos letras en el buscador de arriba.", "Type at least two letters in the search box above.")}>
      {r && (
        <div className="sr">
          <section className="card sr-sec">
            <header><h2>{t("Inmuebles", "Properties")} <span className="badge">{r.assets.total}</span></h2>{r.assets.total > 0 && <Link href={`/panel/inmuebles?q=${enc}`}>{t("Ver en la cartera →", "See in portfolio →")}</Link>}</header>
            {r.assets.items.length ? <ul>{r.assets.items.map((a) => <li key={a.id}><Link href={`/panel/inmuebles/${a.id}`}><b>{a.title || a.address || t("Inmueble", "Property")}</b><span>{[a.title ? a.address : null, a.zone, a.ref_catastral, a.contacts.length ? `${t("Contactos", "Contacts")}: ${a.contacts.join(", ")}` : null].filter(Boolean).join(" · ")}</span></Link></li>)}</ul> : <p className="muted">{t("Ningún inmueble.", "No properties.")}</p>}
          </section>
          <section className="card sr-sec">
            <header><h2>{t("Contactos", "Contacts")} <span className="badge">{r.contacts.total}</span></h2>{r.contacts.total > 0 && <Link href={`/panel/contactos?q=${enc}`}>{t("Ver en contactos →", "See in contacts →")}</Link>}</header>
            {r.contacts.items.length ? <ul>{r.contacts.items.map((c) => <li key={c.id}><Link href={`/panel/contactos/${c.id}`}><b>{c.full_name}</b><span>{[c.roles.map((x) => tr(ROLE_LABEL[x as ContactRole] ?? x, lang)).join(", "), c.phone, c.email, c.context].filter(Boolean).join(" · ")}</span></Link></li>)}</ul> : <p className="muted">{t("Ningún contacto.", "No contacts.")}</p>}
          </section>
          <section className="card sr-sec">
            <header><h2>{t("Oportunidades", "Opportunities")} <span className="badge">{r.leads.total}</span></h2>{r.leads.total > 0 && <Link href={`/panel/leads?q=${enc}`}>{t("Ver en el tablero →", "See on the board →")}</Link>}</header>
            {r.leads.items.length ? <ul>{r.leads.items.map((l) => <li key={l.id}><Link href={l.contact ? `/panel/contactos/${l.contact.id}` : `/panel/leads?q=${enc}`}><b>{l.contact?.name ?? t("Oportunidad", "Opportunity")} · {KIND[l.kind] ? t(...KIND[l.kind]) : l.kind}</b><span>{[tr(STAGE[l.status], lang), l.zone, l.asset, l.needs].filter(Boolean).join(" · ")}</span></Link></li>)}</ul> : <p className="muted">{t("Ninguna oportunidad.", "No opportunities.")}</p>}
          </section>
        </div>
      )}
    </PanelShell>
  );
}

import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { searchAll } from "@/lib/agency/search";
import { PanelShell } from "@/components/panel/PanelShell";
import { ROLE_LABEL, type ContactRole } from "@/lib/agency/crm";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Buscar", robots: { index: false } };

const KIND: Record<string, string> = { comprador: "Comprar", inquilino: "Alquilar", propietario: "Captación" };
const STAGE: Record<string, string> = { nuevo: "Nuevo", contactado: "Contactado", visita: "Visita", oferta: "Oferta", ganado: "Ganado", perdido: "Perdido" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const m = await requireMembership("/panel/buscar");
  const q = ((await searchParams).q ?? "").trim().slice(0, 120);
  const r = q.length >= 2 ? await searchAll(m, q, 50) : null;
  const n = r ? r.assets.total + r.contacts.total + r.leads.total : 0;
  const enc = encodeURIComponent(q);
  return (
    <PanelShell m={m} current="/panel/buscar" title={q ? `Resultados para «${q}»` : "Buscar"} sub={r ? `${n} resultado${n === 1 ? "" : "s"} en inmuebles, contactos y oportunidades. Busca por dirección, barrio, referencia, nombre, teléfono, email o lo que necesita cada cliente.` : "Escribe al menos dos letras en el buscador de arriba."}>
      {r && (
        <div className="sr">
          <section className="card sr-sec">
            <header><h2>Inmuebles <span className="badge">{r.assets.total}</span></h2>{r.assets.total > 0 && <Link href={`/panel/inmuebles?q=${enc}`}>Ver en la cartera →</Link>}</header>
            {r.assets.items.length ? <ul>{r.assets.items.map((a) => <li key={a.id}><Link href={`/panel/inmuebles/${a.id}`}><b>{a.title || a.address || "Inmueble"}</b><span>{[a.title ? a.address : null, a.zone, a.ref_catastral, a.contacts.length ? `Contactos: ${a.contacts.join(", ")}` : null].filter(Boolean).join(" · ")}</span></Link></li>)}</ul> : <p className="muted">Ningún inmueble.</p>}
          </section>
          <section className="card sr-sec">
            <header><h2>Contactos <span className="badge">{r.contacts.total}</span></h2>{r.contacts.total > 0 && <Link href={`/panel/contactos?q=${enc}`}>Ver en contactos →</Link>}</header>
            {r.contacts.items.length ? <ul>{r.contacts.items.map((c) => <li key={c.id}><Link href={`/panel/contactos/${c.id}`}><b>{c.full_name}</b><span>{[c.roles.map((x) => ROLE_LABEL[x as ContactRole] ?? x).join(", "), c.phone, c.email, c.context].filter(Boolean).join(" · ")}</span></Link></li>)}</ul> : <p className="muted">Ningún contacto.</p>}
          </section>
          <section className="card sr-sec">
            <header><h2>Oportunidades <span className="badge">{r.leads.total}</span></h2>{r.leads.total > 0 && <Link href={`/panel/leads?q=${enc}`}>Ver en el tablero →</Link>}</header>
            {r.leads.items.length ? <ul>{r.leads.items.map((l) => <li key={l.id}><Link href={l.contact ? `/panel/contactos/${l.contact.id}` : `/panel/leads?q=${enc}`}><b>{l.contact?.name ?? "Oportunidad"} · {KIND[l.kind] ?? l.kind}</b><span>{[STAGE[l.status], l.zone, l.asset, l.needs].filter(Boolean).join(" · ")}</span></Link></li>)}</ul> : <p className="muted">Ninguna oportunidad.</p>}
          </section>
        </div>
      )}
    </PanelShell>
  );
}

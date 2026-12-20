import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { planView } from "@/lib/agency/arrears";
import { Accept } from "./Accept";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Plan de pagos", robots: { index: false } };

const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
const day = (x: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(new Date(x.length === 10 ? `${x}T12:00:00Z` : x));

/** Plan de pagos que la inmobiliaria propone al inquilino: lo ve y lo acepta sin contraseña. */
export default async function PlanPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await planView(token);
  if (!p) notFound();
  const a = p.agency;
  const name = a?.name ?? "la inmobiliaria";
  return (
    <main className="vb ow">
      <header className="vb-head" style={{ borderColor: a?.brand_color ?? undefined }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a?.logo_url ? <img src={a.logo_url} alt={name} /> : <b>{name}</b>}
      </header>
      <section className="vb-card stack" style={{ gap: 20 }}>
        <div>
          <h1>Plan de pagos de {p.where}</h1>
          <p className="vb-sub">{name} te propone repartir {eur(p.total)} pendientes ({new Intl.ListFormat("es-ES", { type: "conjunction" }).format(p.periods.map((x) => x.toLowerCase()))}) en {p.installments.length} cuotas, que pagas junto con la renta de cada mes.</p>
        </div>
        <ul className="imp-q" aria-label="Cuotas">{p.installments.map((q) => <li key={q.date}><span>{day(q.date)}</span><b>{eur(q.amount)}</b></li>)}</ul>
        {p.status === "aceptado" ? (
          <div className="vb-done" role="status"><b>Ya aceptaste este plan{p.acceptedAt ? ` el ${day(p.acceptedAt)}` : ""}</b><p>Mientras pagues cada cuota en su fecha, solo te escribiremos unos días antes de cada una para recordártela. Si tienes un problema con alguna, llama a {name} antes de la fecha.</p></div>
        ) : p.status !== "propuesto" ? (
          <p className="error">Este plan ya no está disponible. Escribe o llama a {name}.</p>
        ) : p.expired ? (
          <p className="error">Este enlace ha caducado. Pide uno nuevo a {name}.</p>
        ) : (
          <Accept token={token} agency={name} />
        )}
        {(a?.contact_phone || a?.contact_email) && <p className="t-14" style={{ margin: 0 }}>{name}{a?.contact_phone ? <> · <a href={`tel:${a.contact_phone.replace(/\s/g, "")}`}>{a.contact_phone}</a></> : null}{a?.contact_email ? <> · <a href={`mailto:${a.contact_email}`}>{a.contact_email}</a></> : null}</p>}
      </section>
      <p className="vb-foot">Enlace preparado con Urbalens para {name}.</p>
    </main>
  );
}

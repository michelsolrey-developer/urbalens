import type { clientPortalView } from "@/lib/agency/clients";
import { monthName } from "@/lib/agency/rentals-core";
import { QuoteDecision } from "./QuoteDecision";

type View = NonNullable<Awaited<ReturnType<typeof clientPortalView>>>;
const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Portal de un cliente propietario: toda su cartera en un enlace, con presupuestos por aprobar e informes. */
export function ClientPortal({ v, token }: { v: View; token: string }) {
  const month = new Date().toLocaleDateString("es-ES", { month: "long", timeZone: "Europe/Madrid" });
  return (
    <main className="vb ow">
      <header className="vb-head" style={{ borderColor: v.agency.brand_color ?? undefined }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.agency.logo_url ? <img src={v.agency.logo_url} alt={v.agency.name} /> : <b>{v.agency.name}</b>}
      </header>
      <section className="vb-card stack" style={{ gap: 22 }}>
        <div>
          <h1>Tu cartera</h1>
          <p className="vb-sub">{v.first ? `Hola, ${v.first}. ` : ""}Así van {v.stats.units === 1 ? "el inmueble" : `los ${v.stats.units} inmuebles`} de {v.clientName} que gestiona {v.agency.name}.</p>
          {v.expired && <p className="error">Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.</p>}
        </div>

        {v.stats.units > 0 && (
          <ul className="cap-stats cl-pstats">
            <li><b>{v.stats.rented} de {v.stats.units}</b><span>Alquiladas</span></li>
            <li><b>{v.stats.rent ? eur(v.stats.rent) : "—"}</b><span>Renta de {month}</span>{v.stats.unpaid > 0 ? <small className="ed-bad">{eur(v.stats.unpaid)} pendientes</small> : v.stats.rent ? <small>Todo cobrado</small> : null}</li>
          </ul>
        )}

        {v.quotes.length > 0 && !v.expired && (
          <div className="stack" style={{ gap: 10 }}>
            <b>Necesitamos tu visto bueno</b>
            {v.quotes.map((x) => (
              <div key={x.id} className="ow-cand stack" style={{ gap: 8 }}>
                <div><b>{x.title}</b> · {x.where}{x.cost_estimate != null && <> · presupuesto de <b>{eur(Number(x.cost_estimate))}</b></>}{x.supplier ? ` · ${x.supplier}` : ""}</div>
                {x.description && <p className="t-14" style={{ margin: 0 }}>{x.description}</p>}
                <QuoteDecision token={token} incidentId={x.id} scope="cliente" />
              </div>
            ))}
          </div>
        )}

        {v.rows.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <b>Tus inmuebles este mes</b>
            <ul className="ow-pay cl-prows">{v.rows.map((x) => <li key={x.where}><span>{x.where}</span><span className={`chip ${x.tone}`}>{x.text}</span><span className="num">{x.amount != null ? eur(x.amount) : "—"}</span></li>)}</ul>
          </div>
        )}

        {v.open.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <b>Incidencias en curso</b>
            <ul className="cap-papers">{v.open.map((x) => <li key={x.id}><span><b>{x.title}</b> · {x.where} · {x.status}</span></li>)}</ul>
          </div>
        )}

        <div className="stack" style={{ gap: 8 }}>
          <b>Informes mensuales</b>
          {v.reports.length ? v.reports.map((x, i) => <details key={x.period} open={i === 0} className="ow-rep"><summary>{cap(monthName(x.period))}</summary><p className="ag-draft-ro">{x.draft}</p></details>)
            : <p className="t-14" style={{ margin: 0 }}>Aún no hay informes. Te enviaremos el primero a principios de mes.</p>}
        </div>

        {(v.agency.contact_phone || v.agency.contact_email) && <p className="t-14" style={{ margin: 0 }}>¿Dudas? {v.agency.name}{v.agency.contact_phone ? <> · <a href={`tel:${v.agency.contact_phone.replace(/\s/g, "")}`}>{v.agency.contact_phone}</a></> : null}{v.agency.contact_email ? <> · <a href={`mailto:${v.agency.contact_email}`}>{v.agency.contact_email}</a></> : null}</p>}
      </section>
      <p className="vb-foot">Portal preparado con Urbalens para {v.agency.name}. Es información de tus alquileres con su fuente, no asesoramiento jurídico ni fiscal. No compartas este enlace.</p>
    </main>
  );
}

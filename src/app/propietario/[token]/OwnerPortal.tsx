import type { ownerPortalView } from "@/lib/agency/rentals";
import { INCIDENT_LABEL, monthName } from "@/lib/agency/rentals-core";
import { QuoteDecision } from "./QuoteDecision";

type View = NonNullable<Awaited<ReturnType<typeof ownerPortalView>>>;
const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
const day = (x: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(new Date(x.length === 10 ? `${x}T12:00:00Z` : x));
const PAY: Record<string, [string, string]> = { pagado: ["ok", "Cobrado"], parcial: ["warn", "Cobro parcial"], vencido: ["no", "Pendiente"], pendiente: ["", "Aún no vence"], futuro: ["", "—"] };

/** Portal del propietario de un piso alquilado: contrato, cobros, presupuestos por aprobar, incidencias e informes. */
export function OwnerPortal({ v, token }: { v: View; token: string }) {
  const first = v.owner?.trim().split(/\s+/)[0];
  const quotes = v.incidents.filter((x) => x.status === "aprobacion");
  const open = v.incidents.filter((x) => x.status !== "resuelta" && x.status !== "aprobacion");
  const done = v.incidents.filter((x) => x.status === "resuelta").slice(0, 6);
  return (
    <main className="vb ow">
      <header className="vb-head" style={{ borderColor: v.agency.brand_color ?? undefined }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.agency.logo_url ? <img src={v.agency.logo_url} alt={v.agency.name} /> : <b>{v.agency.name}</b>}
      </header>
      <section className="vb-card stack" style={{ gap: 22 }}>
        <div>
          <h1>{v.where}</h1>
          <p className="vb-sub">{first ? `Hola, ${first}. ` : ""}Aquí tienes al día tu alquiler: cobros, incidencias e informes de {v.agency.name}.</p>
          {v.expired && <p className="error">Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.</p>}
        </div>

        {quotes.length > 0 && !v.expired && (
          <div className="stack" style={{ gap: 10 }}>
            <b>Necesitamos tu visto bueno</b>
            {quotes.map((x) => (
              <div key={x.id} className="ow-cand stack" style={{ gap: 8 }}>
                <div><b>{x.title}</b>{x.cost_estimate != null && <> · presupuesto de <b>{eur(Number(x.cost_estimate))}</b></>}{x.supplier ? ` · ${x.supplier}` : ""}</div>
                {x.description && <p className="t-14" style={{ margin: 0 }}>{x.description}</p>}
                <QuoteDecision token={token} incidentId={x.id} />
              </div>
            ))}
          </div>
        )}

        {v.contract && (
          <div className="cap-facts">
            <div className="cap-dl"><b>Contrato</b><dl>
              <div><dt>Renta vigente</dt><dd>{v.contract.rent ? `${eur(v.contract.rent)} al mes` : "—"}</dd></div>
              {v.contract.tenant && <div><dt>Inquilino</dt><dd>{v.contract.tenant}</dd></div>}
              {v.contract.start && <div><dt>Inicio</dt><dd>{day(v.contract.start)}</dd></div>}
              {v.contract.end && <div><dt>Periodo en curso hasta</dt><dd>{day(v.contract.end)}</dd></div>}
              {v.contract.nextUpdate && <div><dt>Próxima actualización de la renta</dt><dd>{day(v.contract.nextUpdate)}</dd></div>}
            </dl></div>
            {v.contract.lau && (
              <div className="cap-dl"><b>Lo que dice la ley</b>
                {v.contract.lau.lines.map((l) => <p key={l.source}>{l.text}<small>Fuente: <a href={l.url} target="_blank" rel="noreferrer">{l.source}</a></small></p>)}
              </div>
            )}
          </div>
        )}

        {v.months.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <b>Cobros</b>
            <ul className="ow-pay">{v.months.slice(0, 6).map((x) => <li key={x.period}><span>{monthName(x.period)}</span><span className={`chip ${PAY[x.status][0]}`}>{PAY[x.status][1]}</span><span className="num">{eur(x.paid)} / {eur(x.due)}</span></li>)}</ul>
          </div>
        )}

        <div className="stack" style={{ gap: 8 }}>
          <b>Incidencias</b>
          {!open.length && !done.length ? <p className="t-14" style={{ margin: 0 }}>No hay incidencias.</p> : (
            <ul className="cap-papers">
              {open.map((x) => <li key={x.id}><span><b>{x.title}</b> · {INCIDENT_LABEL[x.status]}{x.cost_estimate != null ? ` · ${eur(Number(x.cost_estimate))}` : ""}</span></li>)}
              {done.map((x) => <li key={x.id} className="ok"><span><b>{x.title}</b> · Resuelta{x.resolved_at ? ` el ${day(x.resolved_at)}` : ""}{x.cost_final != null ? ` · ${eur(Number(x.cost_final))}` : ""}</span></li>)}
            </ul>
          )}
        </div>

        {v.reports.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <b>Informes mensuales</b>
            {v.reports.map((x, i) => <details key={x.period} open={i === 0} className="ow-rep"><summary>{monthName(x.period)}</summary><p className="ag-draft-ro">{x.draft}</p></details>)}
          </div>
        )}

        {(v.agency.contact_phone || v.agency.contact_email) && <p className="t-14" style={{ margin: 0 }}>¿Dudas? {v.agency.name}{v.agency.contact_phone ? <> · <a href={`tel:${v.agency.contact_phone.replace(/\s/g, "")}`}>{v.agency.contact_phone}</a></> : null}{v.agency.contact_email ? <> · <a href={`mailto:${v.agency.contact_email}`}>{v.agency.contact_email}</a></> : null}</p>}
      </section>
      <p className="vb-foot">Portal preparado con Urbalens para {v.agency.name}. Es información de tu alquiler con su fuente, no asesoramiento jurídico ni fiscal. No compartas este enlace.</p>
    </main>
  );
}

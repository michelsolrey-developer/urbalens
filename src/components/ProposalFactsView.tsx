import type { ProposalFacts } from "@/lib/agency/captacion-core";

const eur = (n: number) => `${Math.round(n).toLocaleString("es-ES")} €`;
const PAPER: Record<string, [string, string]> = {
  vigente: ["ok", "Lo tenemos"], registro: ["ok", "Consta en el registro oficial"], no_aplica: ["na", "No hace falta"],
  falta: ["", "Hará falta"], caduca: ["", "Caduca pronto"], caducado: ["", "Caducado: hay que renovarlo"],
};

/** Datos oficiales del inmueble, cada uno con su fuente. Se usa en la propuesta pública y en su vista previa del panel. */
export function ProposalFactsView({ f }: { f: ProposalFacts }) {
  const empty = !f.building.length && !f.market.length && !f.reference;
  return (
    <div className="stack" style={{ gap: 18 }}>
      {empty && <p className="muted t-14" style={{ margin: 0 }}>Aún no tenemos el informe oficial de este inmueble. En cuanto esté, la propuesta incluirá los datos del Catastro, del mercado y de los registros.</p>}
      {(f.building.length > 0 || f.market.length > 0) && (
        <div className="cap-facts">
          {f.building.length > 0 && (
            <div className="cap-dl"><b>El inmueble</b><dl>
              {f.building.map((x) => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}<small>Fuente: {x.source}</small></dd></div>)}
            </dl></div>
          )}
          {(f.market.length > 0 || f.reference) && (
            <div className="cap-dl"><b>El mercado de la zona</b><dl>
              {f.reference && <div><dt>Referencia oficial para {Math.round(f.reference.m2)} m²</dt><dd>≈ {eur(f.reference.total)}<small>{Math.round(f.reference.eurM2).toLocaleString("es-ES")} €/m² × {Math.round(f.reference.m2)} m² · Fuente: {f.reference.source}. {f.reference.bigCity ? "Es la media de toda la ciudad: mezcla barrios muy distintos. " : ""}Es una referencia, no una tasación.</small></dd></div>}
              {f.market.map((x) => <div key={x.label}><dt>{x.label}</dt><dd>{x.value}<small>Fuente: {x.source}{x.note ? `. ${x.note}` : ""}</small></dd></div>)}
            </dl></div>
          )}
        </div>
      )}
      {f.papers.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <b>Los papeles para {f.operation === "venta" ? "vender" : "alquilar"}</b>
          <ul className="cap-papers">{f.papers.map((p) => <li key={p.label} className={PAPER[p.status]?.[0]}><span><b>{p.label}</b> · {p.status === "registro" || p.status === "no_aplica" ? p.why ?? PAPER[p.status][1] : <>{PAPER[p.status]?.[1] ?? p.status}{p.why && p.status !== "vigente" ? <span className="muted"> — {p.why}</span> : null}</>}</span></li>)}</ul>
        </div>
      )}
      {f.issues.length > 0 && (
        <div className="stack" style={{ gap: 8 }}>
          <b>Lo que conviene revisar antes</b>
          <ul className="cap-papers">{f.issues.map((x) => <li key={x.title}><span><b>{x.title}</b> · {x.detail} <span className="muted">Fuente: {x.source}</span></span></li>)}</ul>
        </div>
      )}
    </div>
  );
}

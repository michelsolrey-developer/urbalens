import { CheckList } from "@/components/CheckList";
import { CostCalculator } from "@/components/CostCalculator";
import { ActasReader } from "@/components/ActasReader";
import { DocumentReader } from "@/components/DocumentReader";
import type { ReportSections, ReportSummary, ReportInput, FutureItem } from "@/lib/report/types";
import { eur } from "@/lib/format";
import { locale, makeT, type Lang } from "@/i18n/core";

const SCOPE: Record<NonNullable<FutureItem["scope"]>, [string, string]> = { parcela: ["En tu parcela", "On your plot"], punto: ["Cerca", "Nearby"], distrito: ["En el distrito", "In the district"], ciudad: ["En la ciudad", "In the city"] };

export type ReportRow = {
  id: string; input: unknown; summary: unknown; sections: unknown; created_at: string;
  properties: unknown;
};

/** Cuerpo del informe. Se usa en /informe/[id] y en el enlace con la marca de la agencia (/r/[token]). */
export function ReportView({ r, signedIn, shared = false, owner = true, before, after, lang = "es" }: { r: ReportRow; signedIn: boolean; shared?: boolean; owner?: boolean; before?: React.ReactNode; after?: React.ReactNode; lang?: Lang }) {
  const t = makeT(lang);
  const e = (n: number) => eur(n, lang);
  const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { ref_catastral: string; address: string | null; year_built: number | null; built_m2: number | null; use: string | null } | null;
  const s = r.sections as ReportSections;
  const sum = r.summary as ReportSummary;
  const input = r.input as ReportInput;
  const useful = p?.built_m2 ? Math.round(Number(p.built_m2) * 0.85) : 70;
  const ok = (s.fuentes ?? []).filter((f) => f.ok).length;
  const user = signedIn;

  return (
    <div className="wrap">
      {before}
      <div className="rep-head">
        <div>
          <div className="eyebrow">{t("Informe · datos consultados el", "Report · data checked on")} {new Date(r.created_at).toLocaleDateString(locale(lang))}{s.zona?.barri ? ` · ${s.zona.barri}, ${s.zona.district}` : ""}</div>
          <h1>{p?.address ?? input.query}</h1>
          <div className="muted">{t("Ref. catastral", "Cadastral ref.")} <span style={{ fontFamily: "var(--f-mono)", fontSize: 13 }}>{p?.ref_catastral}</span></div>
        </div>
        <div className="facts">
          <div><b className="num">{p?.year_built ?? "—"}</b><span>{t("Año de construcción", "Year built")}</span></div>
          <div><b className="num">{p?.built_m2 ? `${p.built_m2} m²` : "—"}</b><span>{t("Construidos (Catastro)", "Built area (Cadastre)")}</span></div>
          <div><b className="num">{input.price ? e(input.price) : "—"}</b><span>{t("Precio indicado", "Stated price")}</span></div>
          <div><b>{p?.use ?? "—"}</b><span>{t("Uso catastral", "Cadastral use")}</span></div>
        </div>
      </div>

      <div className="card verdict">
        <div className="lights">
          <div className="light r"><b className="num">{sum.red}</b><span>{t("Rojas", "Red")}</span></div>
          <div className="light a"><b className="num">{sum.amber}</b><span>{t("Ámbar", "Amber")}</span></div>
          <div className="light g"><b className="num">{sum.green}</b><span>{t("Verdes", "Green")}</span></div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>{t("Principales asuntos", "Key issues")}</div>
          <ul className="issues">{sum.issues.map((i, k) => <li key={k}><span className={`dot ${i.level}`} /><span>{i.text}</span></li>)}</ul>
        </div>
      </div>

      <nav className="jump" aria-label={t("Secciones del informe", "Report sections")}>
        <a href="#edificio">{t("El edificio", "The building")}</a><a href="#coste">{t("Coste", "Cost")}</a><a href="#alrededor">{t("Alrededor", "Nearby")}</a>{!shared && owner && <a href="#documentos">{t("Documentos", "Documents")}</a>}<a href="#riesgos">{t("Terreno", "Ground")}</a><a href="#entorno">{t("Entorno", "Surroundings")}</a><a href="#mercado">{t("Mercado", "Market")}</a><a href="#historia">{t("Historia", "History")}</a><a href="#consultas">{t("Consultas", "Lookups")}</a>
      </nav>

      <section className="panel" id="edificio">
        <div className="panel-head"><span className="n">01</span><h2>{t("El edificio", "The building")}</h2></div>
        <p className="lead">{t("Lo que pasa dentro del edificio y no se ve en la visita.", "What goes on inside the building that you can't see at the viewing.")}</p>
        <CheckList checks={s.edificio} lang={lang} />
      </section>

      <section className="panel" id="coste">
        <div className="panel-head"><span className="n">02</span><h2>{t("Coste de vivir", "Cost of living there")}</h2></div>
        <p className="lead">{t("Lo que pagas al comprar y lo que pagarás cada año. Ajusta los supuestos.", "What you pay when you buy and what you'll pay every year. Adjust the assumptions.")}</p>
        <CostCalculator initialPrice={input.price ?? 350000} usefulM2={useful} eurPerKwh={s.energia?.eurPerKwh} kwhPerM2Year={s.energia?.kwhPerM2Year} energyNote={s.energia?.note} />
        {!!s.ayudas?.length && (
          <>
            <h3 style={{ marginTop: 22 }}>{t("Ayudas publicadas que pueden reducir derramas o reformas", "Published grants that could reduce levies or renovation costs")}</h3>
            <ul className="links">{s.ayudas.map((a, i) => <li key={i}>{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a> : a.title}<span>{[a.organ, a.date].filter(Boolean).join(" · ")} · BDNS</span></li>)}</ul>
          </>
        )}
      </section>

      <section className="panel" id="alrededor">
        <div className="panel-head"><span className="n">03</span><h2>{t("Lo que va a pasar alrededor", "What is going to happen nearby")}</h2></div>
        <p className="lead">{t("Planeamiento que afecta a la parcela, obras licitadas y boletines oficiales.", "Planning affecting the plot, tendered works and official gazettes.")}</p>
        {s.futuro.length ? (
          <ul className="issues">{s.futuro.map((f, i) => (
            <li key={i}><span className="dot amber" /><span>
              {f.scope && <span className="scope">{t(...SCOPE[f.scope])} · </span>}<b>{f.title}</b>{f.detail ? ` · ${f.detail}` : ""}{f.amountEur ? ` · ${e(f.amountEur)}` : ""} {f.url && <a href={f.url} target="_blank" rel="noopener noreferrer">{t("Ver fuente", "View source")}</a>}{" "}
              <span className="muted">({[f.date, f.distanceM ? `${f.distanceM} m` : null, f.source].filter(Boolean).join(" · ")})</span>
            </span></li>
          ))}</ul>
        ) : <p className="muted">{t("Aún no hay eventos cargados para esta zona.", "No events loaded for this area yet.")}</p>}
      </section>

      {!shared && owner && (
      <section className="panel no-print" id="documentos">
          <div className="panel-head"><span className="n">04</span><h2>{t("Lector de documentos", "Document reader")}</h2></div>
          <p className="lead">{t("Pega las actas, la ITE, la nota simple, el recibo del IBI o el certificado energético: extraemos los datos y los cruzamos con Catastro.", "Paste the meeting minutes, building inspection, registry extract, property tax bill or energy certificate: we extract the data and check it against the Cadastre.")}</p>
          <ActasReader reportId={r.id} signedIn={!!user} />
          {user && <DocumentReader reportId={r.id} signedIn />}
        </section>
      )}

      <section className="panel" id="riesgos">
        <div className="panel-head"><span className="n">05</span><h2>{t("Terreno", "Ground")}</h2></div>
        <p className="lead">{t("Riesgos físicos sobre la parcela exacta.", "Physical hazards on the exact plot.")}</p>
        <CheckList checks={s.riesgos} lang={lang} />
      </section>

      <section className="panel" id="entorno">
        <div className="panel-head"><span className="n">06</span><h2>{t("Entorno y vida diaria", "Surroundings and daily life")}</h2></div>
        <p className="lead">{t("Ruido medido, aire, seguridad y lo que tienes cerca.", "Measured noise, air, safety and what you have nearby.")}</p>
        <CheckList checks={s.entorno ?? []} lang={lang} />
        {!!s.cerca?.length && (
          <>
            <h3 style={{ marginTop: 22 }}>{t("A menos de 800 m", "Within 800 m")}</h3>
            <ul className="near">{s.cerca.map((n) => <li key={n.kind}><b>{n.label} · {n.distanceM} m</b>{n.name}</li>)}</ul>
            <p className="muted" style={{ fontSize: 12.5 }}>{t("Distancias en línea recta. Datos © colaboradores de OpenStreetMap (ODbL), Bicing y TMB.", "Straight-line distances. Data © OpenStreetMap contributors (ODbL), Bicing and TMB.")}</p>
          </>
        )}
      </section>

      <section className="panel" id="mercado">
        <div className="panel-head"><span className="n">07</span><h2>{t("Precio y mercado", "Price and market")}</h2></div>
        <p className="lead">{t("Datos oficiales, no precios de portales.", "Official data, not portal prices.")}</p>
        {s.mercado.length ? (
          <div className="metrics">{s.mercado.map((m) => <div key={m.label} className="card metric"><span>{m.label}</span><b>{m.value}</b>{m.note && <span>{m.note}</span>}<span className="scope">{m.source}</span></div>)}</div>
        ) : <p className="muted">{t("Sin datos de mercado ahora mismo.", "No market data right now.")}</p>}
      </section>

      {!!s.historia?.length && (
        <section className="panel" id="historia">
          <div className="panel-head"><span className="n">08</span><h2>{t("La manzana a lo largo del tiempo", "The block over time")}</h2></div>
          <p className="lead">{t("Fotografía aérea del ICGC centrada en la parcela.", "ICGC aerial photography centred on the plot.")}</p>
          <div className="ortho">{s.historia.map((h) => (
            <figure key={h.year}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={h.url} alt={t(`Vista aérea de la manzana en ${h.year}`, `Aerial view of the block in ${h.year}`)} loading="lazy" />
              <figcaption>{h.year}</figcaption>
            </figure>
          ))}</div>
          <p className="muted" style={{ fontSize: 12.5 }}>{t("Ortofotos © Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0).", "Orthophotos © Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0).")}</p>
        </section>
      )}

      {!!s.consultas?.length && (
        <section className="panel" id="consultas" style={{ paddingBottom: 40 }}>
          <div className="panel-head"><span className="n">09</span><h2>{t("Consultas oficiales", "Official lookups")}</h2></div>
          <p className="lead">{t("Lo que no tiene acceso abierto se consulta en origen. Te dejamos el enlace directo.", "What isn't openly available is checked at source. Here is the direct link.")}</p>
          <ul className="links">{s.consultas.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a><span>{l.note}</span></li>)}</ul>
          {!!s.fuentes?.length && (
            <>
              <h3 style={{ marginTop: 22 }}>{t(`Fuentes consultadas para este informe (${ok} de ${s.fuentes.length} respondieron)`, `Sources checked for this report (${ok} of ${s.fuentes.length} responded)`)}</h3>
              <div className="srcs">{s.fuentes.map((f) => <span key={f.source} className={`chip ${f.ok ? "ok" : "warn"}`}><i />{f.source}</span>)}</div>
            </>
          )}
        </section>
      )}
      {after}
    </div>
  );
}

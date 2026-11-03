import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CheckList } from "@/components/CheckList";
import { CostCalculator } from "@/components/CostCalculator";
import { ActasReader } from "@/components/ActasReader";
import { DocumentReader } from "@/components/DocumentReader";
import type { ReportSections, ReportSummary, ReportInput, FutureItem } from "@/lib/report/types";
import { eur } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Informe", robots: { index: false } };

const UUID = /^[0-9a-f-]{36}$/i;
const SCOPE: Record<NonNullable<FutureItem["scope"]>, string> = { parcela: "En tu parcela", punto: "Cerca", distrito: "En el distrito", ciudad: "En la ciudad" };

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const { data: r } = await db
    .from("reports")
    .select("id, kind, input, summary, sections, created_at, properties(ref_catastral, address, year_built, built_m2, use, floor, door)")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { ref_catastral: string; address: string | null; year_built: number | null; built_m2: number | null; use: string | null } | null;
  const s = r.sections as ReportSections;
  const sum = r.summary as ReportSummary;
  const input = r.input as ReportInput;
  const useful = p?.built_m2 ? Math.round(Number(p.built_m2) * 0.85) : 70;
  const ok = (s.fuentes ?? []).filter((f) => f.ok).length;

  return (
    <div className="wrap">
      <div className="rep-head">
        <div>
          <div className="eyebrow">Informe · {new Date(r.created_at).toLocaleDateString("es-ES")}{s.zona?.barri ? ` · ${s.zona.barri}, ${s.zona.district}` : ""}</div>
          <h1>{p?.address ?? input.query}</h1>
          <div className="muted">Ref. catastral <span style={{ fontFamily: "var(--f-mono)", fontSize: 13 }}>{p?.ref_catastral}</span></div>
        </div>
        <div className="facts">
          <div><b className="num">{p?.year_built ?? "—"}</b><span>Año de construcción</span></div>
          <div><b className="num">{p?.built_m2 ? `${p.built_m2} m²` : "—"}</b><span>Construidos (Catastro)</span></div>
          <div><b className="num">{input.price ? eur(input.price) : "—"}</b><span>Precio indicado</span></div>
          <div><b>{p?.use ?? "—"}</b><span>Uso catastral</span></div>
        </div>
      </div>

      <div className="card verdict">
        <div className="lights">
          <div className="light r"><b className="num">{sum.red}</b><span>Rojas</span></div>
          <div className="light a"><b className="num">{sum.amber}</b><span>Ámbar</span></div>
          <div className="light g"><b className="num">{sum.green}</b><span>Verdes</span></div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>Principales asuntos</div>
          <ul className="issues">{sum.issues.map((i, k) => <li key={k}><span className={`dot ${i.level}`} /><span>{i.text}</span></li>)}</ul>
        </div>
      </div>

      <nav className="jump" aria-label="Secciones del informe">
        <a href="#edificio">El edificio</a><a href="#coste">Coste</a><a href="#alrededor">Alrededor</a><a href="#documentos">Actas</a><a href="#riesgos">Terreno</a><a href="#entorno">Entorno</a><a href="#mercado">Mercado</a><a href="#historia">Historia</a><a href="#consultas">Consultas</a>
      </nav>

      <section className="panel" id="edificio">
        <div className="panel-head"><span className="n">01</span><h2>El edificio</h2></div>
        <p className="lead">Lo que pasa dentro del edificio y no se ve en la visita.</p>
        <CheckList checks={s.edificio} />
      </section>

      <section className="panel" id="coste">
        <div className="panel-head"><span className="n">02</span><h2>Coste de vivir</h2></div>
        <p className="lead">Lo que pagas al comprar y lo que pagarás cada año. Ajusta los supuestos.</p>
        <CostCalculator initialPrice={input.price ?? 350000} usefulM2={useful} eurPerKwh={s.energia?.eurPerKwh} kwhPerM2Year={s.energia?.kwhPerM2Year} energyNote={s.energia?.note} />
        {!!s.ayudas?.length && (
          <>
            <h3 style={{ marginTop: 22 }}>Ayudas publicadas que pueden reducir derramas o reformas</h3>
            <ul className="links">{s.ayudas.map((a, i) => <li key={i}>{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a> : a.title}<span>{[a.organ, a.date].filter(Boolean).join(" · ")} · BDNS</span></li>)}</ul>
          </>
        )}
      </section>

      <section className="panel" id="alrededor">
        <div className="panel-head"><span className="n">03</span><h2>Lo que va a pasar alrededor</h2></div>
        <p className="lead">Planeamiento que afecta a la parcela, obras licitadas y boletines oficiales.</p>
        {s.futuro.length ? (
          <ul className="issues">{s.futuro.map((f, i) => (
            <li key={i}><span className="dot amber" /><span>
              {f.scope && <span className="scope">{SCOPE[f.scope]} · </span>}<b>{f.title}</b>{f.detail ? ` · ${f.detail}` : ""}{f.amountEur ? ` · ${eur(f.amountEur)}` : ""} {f.url && <a href={f.url} target="_blank" rel="noopener noreferrer">Ver fuente</a>}{" "}
              <span className="muted">({[f.date, f.distanceM ? `${f.distanceM} m` : null, f.source].filter(Boolean).join(" · ")})</span>
            </span></li>
          ))}</ul>
        ) : <p className="muted">Aún no hay eventos cargados para esta zona.</p>}
      </section>

      <section className="panel" id="documentos">
        <div className="panel-head"><span className="n">04</span><h2>Lector de documentos</h2></div>
        <p className="lead">Pega las actas, la ITE, la nota simple, el recibo del IBI o el certificado energético: extraemos los datos y los cruzamos con Catastro.</p>
        <ActasReader reportId={r.id} signedIn={!!user} />
        {user && <DocumentReader reportId={r.id} signedIn />}
      </section>

      <section className="panel" id="riesgos">
        <div className="panel-head"><span className="n">05</span><h2>Terreno</h2></div>
        <p className="lead">Riesgos físicos sobre la parcela exacta.</p>
        <CheckList checks={s.riesgos} />
      </section>

      <section className="panel" id="entorno">
        <div className="panel-head"><span className="n">06</span><h2>Entorno y vida diaria</h2></div>
        <p className="lead">Ruido medido, aire, seguridad y lo que tienes cerca.</p>
        <CheckList checks={s.entorno ?? []} />
        {!!s.cerca?.length && (
          <>
            <h3 style={{ marginTop: 22 }}>A menos de 800 m</h3>
            <ul className="near">{s.cerca.map((n) => <li key={n.kind}><b>{n.label} · {n.distanceM} m</b>{n.name}</li>)}</ul>
            <p className="muted" style={{ fontSize: 12.5 }}>Distancias en línea recta. Datos © colaboradores de OpenStreetMap (ODbL), Bicing y TMB.</p>
          </>
        )}
      </section>

      <section className="panel" id="mercado">
        <div className="panel-head"><span className="n">07</span><h2>Precio y mercado</h2></div>
        <p className="lead">Datos oficiales, no precios de portales.</p>
        {s.mercado.length ? (
          <div className="metrics">{s.mercado.map((m) => <div key={m.label} className="card metric"><span>{m.label}</span><b>{m.value}</b>{m.note && <span>{m.note}</span>}<span className="scope">{m.source}</span></div>)}</div>
        ) : <p className="muted">Sin datos de mercado ahora mismo.</p>}
      </section>

      {!!s.historia?.length && (
        <section className="panel" id="historia">
          <div className="panel-head"><span className="n">08</span><h2>La manzana a lo largo del tiempo</h2></div>
          <p className="lead">Fotografía aérea del ICGC centrada en la parcela.</p>
          <div className="ortho">{s.historia.map((h) => (
            <figure key={h.year}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={h.url} alt={`Vista aérea de la manzana en ${h.year}`} loading="lazy" />
              <figcaption>{h.year}</figcaption>
            </figure>
          ))}</div>
          <p className="muted" style={{ fontSize: 12.5 }}>Ortofotos © Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0).</p>
        </section>
      )}

      {!!s.consultas?.length && (
        <section className="panel" id="consultas" style={{ paddingBottom: 40 }}>
          <div className="panel-head"><span className="n">09</span><h2>Consultas oficiales</h2></div>
          <p className="lead">Lo que no tiene acceso abierto se consulta en origen. Te dejamos el enlace directo.</p>
          <ul className="links">{s.consultas.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a><span>{l.note}</span></li>)}</ul>
          {!!s.fuentes?.length && (
            <>
              <h3 style={{ marginTop: 22 }}>Fuentes consultadas para este informe ({ok} de {s.fuentes.length} respondieron)</h3>
              <div className="srcs">{s.fuentes.map((f) => <span key={f.source} className={`chip ${f.ok ? "ok" : "warn"}`}><i />{f.source}</span>)}</div>
            </>
          )}
        </section>
      )}
    </div>
  );
}

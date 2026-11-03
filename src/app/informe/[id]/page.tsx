import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { CheckList } from "@/components/CheckList";
import { CostCalculator } from "@/components/CostCalculator";
import { ActasReader } from "@/components/ActasReader";
import type { ReportSections, ReportSummary, ReportInput } from "@/lib/report/types";
import { eur } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Informe", robots: { index: false } };

const UUID = /^[0-9a-f-]{36}$/i;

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

  return (
    <div className="wrap">
      <div className="rep-head">
        <div>
          <div className="eyebrow">Informe · {new Date(r.created_at).toLocaleDateString("es-ES")}</div>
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
        <a href="#edificio">El edificio</a><a href="#coste">Coste a 10 años</a><a href="#alrededor">Alrededor</a><a href="#documentos">Actas</a><a href="#riesgos">Terreno</a>
      </nav>

      <section className="panel" id="edificio">
        <div className="panel-head"><span className="n">01</span><h2>El edificio</h2></div>
        <p className="lead">Lo que pasa dentro del edificio y no se ve en la visita.</p>
        <CheckList checks={s.edificio} />
      </section>

      <section className="panel" id="coste">
        <div className="panel-head"><span className="n">02</span><h2>Coste de vivir</h2></div>
        <p className="lead">Lo que pagas al comprar y lo que pagarás cada año. Ajusta los supuestos.</p>
        <CostCalculator initialPrice={input.price ?? 350000} usefulM2={useful} />
      </section>

      <section className="panel" id="alrededor">
        <div className="panel-head"><span className="n">03</span><h2>Lo que va a pasar alrededor</h2></div>
        <p className="lead">Planes, obras y licitaciones en un radio de 500 m.</p>
        {s.futuro.length ? (
          <ul className="issues">{s.futuro.map((f, i) => <li key={i}><span className="dot amber" /><span><b>{f.title}</b> · {f.detail} {f.url && <a href={f.url} target="_blank" rel="noopener noreferrer">Ver fuente</a>} <span className="muted">({f.distanceM} m · {f.source})</span></span></li>)}</ul>
        ) : <p className="muted">Aún no hay eventos cargados para esta zona.</p>}
      </section>

      <section className="panel" id="documentos">
        <div className="panel-head"><span className="n">04</span><h2>Lector de actas</h2></div>
        <p className="lead">Pega las actas de la comunidad: extraemos obras, derramas, deudas y conflictos, y calculamos tu parte.</p>
        <ActasReader reportId={r.id} signedIn={!!user} />
      </section>

      <section className="panel" id="riesgos" style={{ paddingBottom: 40 }}>
        <div className="panel-head"><span className="n">05</span><h2>Terreno y entorno</h2></div>
        <p className="lead">Riesgos físicos sobre la parcela exacta.</p>
        <CheckList checks={s.riesgos} />
      </section>
    </div>
  );
}

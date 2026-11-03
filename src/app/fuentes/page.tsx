import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { JOBS } from "@/lib/ingest";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Fuentes de datos" };

/** Consultas en vivo que hace cada informe (no se ingieren: se preguntan al servicio en el momento). */
const LIVE = [
  ["Catastro · OVC (callejero y coordenadas)", "API"],
  ["Catastro INSPIRE · edificios", "WFS"],
  ["ICAEN · certificados energéticos", "SODA"],
  ["Registre de Turisme de Catalunya", "SODA"],
  ["SNCZI · zonas inundables (fluviales y marinas)", "WMS"],
  ["ICGC · riesgos geológicos", "WMS"],
  ["ICGC · ortofotos 1945-hoy", "WMS"],
  ["AMB · calificaciones y expedientes del refundido", "WMS"],
  ["XVPCA · calidad del aire", "SODA"],
  ["Mossos d'Esquadra · hechos penales", "SODA"],
  ["Incasòl · fianzas de alquiler", "SODA"],
  ["Generalitat · zonas de mercado tensionado", "SODA"],
  ["Red Eléctrica · PVPC", "API"],
  ["AEMET · normales climatológicas (con clave)", "API"],
] as const;

export default async function SourcesPage() {
  const supabase = await createClient();
  const { data } = await supabase.from("source_status").select("source, label, kind, ok, rows, detail, checked_at");
  const byId = new Map((data ?? []).map((d) => [d.source, d]));
  return (
    <div className="wrap" style={{ paddingBottom: 40 }}>
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="eyebrow">Transparencia</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,62px)" }}>De dónde sale <em>cada dato.</em></h1>
        <p>Solo usamos fuentes públicas y oficiales. Estas son las que cargamos periódicamente y las que consultamos en vivo para cada informe.</p>
      </section>
      <h2>Ingestas programadas</h2>
      <ul className="links">
        {JOBS.map((j) => {
          const s = byId.get(j.id);
          return (
            <li key={j.id}>
              <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", color: "var(--ink)" }}>
                <b>{j.label}</b>
                <span className={`chip ${!s ? "" : s.ok ? "ok" : "warn"}`}><i />{!s ? "Pendiente" : s.ok ? `${(s.rows ?? 0).toLocaleString("es-ES")} registros` : "Error en la última carga"}</span>
                <span className="scope">{j.kind} · {j.group}</span>
              </span>
              <span>{s ? `Última comprobación: ${new Date(s.checked_at).toLocaleString("es-ES")}` : "Aún no se ha ejecutado."}</span>
            </li>
          );
        })}
      </ul>
      <h2 style={{ marginTop: 28 }}>Consultas en vivo en cada informe</h2>
      <ul className="links">{LIVE.map(([l, k]) => <li key={l}><b>{l}</b><span>{k}</span></li>)}</ul>
    </div>
  );
}

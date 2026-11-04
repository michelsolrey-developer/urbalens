import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { JOBS } from "@/lib/ingest";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Data sources" : "Fuentes de datos" };
}

/** Consultas en vivo que hace cada informe (no se ingieren: se preguntan al servicio en el momento). */
const LIVE = [
  ["Catastro · OVC (callejero y coordenadas)", "Cadastre · OVC (street map and coordinates)", "API"],
  ["Catastro INSPIRE · edificios", "Cadastre INSPIRE · buildings", "WFS"],
  ["ICAEN · certificados energéticos", "ICAEN · energy certificates", "SODA"],
  ["Registre de Turisme de Catalunya", "Catalan Tourism Register", "SODA"],
  ["SNCZI · zonas inundables (fluviales y marinas)", "SNCZI · flood zones (river and coastal)", "WMS"],
  ["ICGC · riesgos geológicos", "ICGC · geological hazards", "WMS"],
  ["ICGC · ortofotos 1945-hoy", "ICGC · orthophotos 1945 to today", "WMS"],
  ["AMB · calificaciones y expedientes del refundido", "AMB · zoning and consolidated plan records", "WMS"],
  ["XVPCA · calidad del aire", "XVPCA · air quality", "SODA"],
  ["Mossos d'Esquadra · hechos penales", "Mossos d'Esquadra · recorded crime", "SODA"],
  ["Incasòl · fianzas de alquiler", "Incasòl · rental deposits", "SODA"],
  ["Generalitat · zonas de mercado tensionado", "Generalitat · rent-controlled market areas", "SODA"],
  ["Red Eléctrica · PVPC", "Red Eléctrica · PVPC regulated tariff", "API"],
  ["AEMET · normales climatológicas (con clave)", "AEMET · climate normals (with key)", "API"],
] as const;

export default async function SourcesPage() {
  const lang = await getLang();
  const t = makeT(lang);
  const supabase = await createClient();
  const { data } = await supabase.from("source_status").select("source, label, kind, ok, rows, detail, checked_at");
  const byId = new Map((data ?? []).map((d) => [d.source, d]));
  return (
    <div className="wrap" style={{ paddingBottom: 40 }}>
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="eyebrow">{t("Transparencia", "Transparency")}</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,62px)" }}>{t("De dónde sale", "Where every figure")} <em>{t("cada dato.", "comes from.")}</em></h1>
        <p>{t("Solo usamos fuentes públicas y oficiales. Estas son las que cargamos periódicamente y las que consultamos en vivo para cada informe.", "We only use official public sources. These are the ones we load regularly and the ones we query live for each report.")}</p>
      </section>
      <h2>{t("Ingestas programadas", "Scheduled loads")}</h2>
      <ul className="links">
        {JOBS.map((j) => {
          const s = byId.get(j.id);
          return (
            <li key={j.id}>
              <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", color: "var(--ink)" }}>
                <b>{t(j.label, j.en)}</b>
                <span className={`chip ${!s ? "" : s.ok ? "ok" : "warn"}`}><i />{!s ? t("Pendiente", "Pending") : s.ok ? `${(s.rows ?? 0).toLocaleString(locale(lang))} ${t("registros", "records")}` : t("Error en la última carga", "Last load failed")}</span>
                <span className="scope">{j.kind} · {j.group}</span>
              </span>
              <span>{s ? `${t("Última comprobación:", "Last checked:")} ${new Date(s.checked_at).toLocaleString(locale(lang))}` : t("Aún no se ha ejecutado.", "Not run yet.")}</span>
            </li>
          );
        })}
      </ul>
      <h2 style={{ marginTop: 28 }}>{t("Consultas en vivo en cada informe", "Live queries in every report")}</h2>
      <ul className="links">{LIVE.map(([l, le, k]) => <li key={l}><b>{t(l, le)}</b><span>{k}</span></li>)}</ul>
    </div>
  );
}

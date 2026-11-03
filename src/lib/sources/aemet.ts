import "server-only";
import { cached, fetchText } from "./http";

/**
 * AEMET OpenData: valores climatológicos normales 1991-2020. Requiere AEMET_API_KEY (gratuita en opendata.aemet.es).
 * Estación 0201D = Barcelona (ciudad). Los campos se detectan por patrón y se guardan en `fields`
 * para poder verificarlos en source_cache.
 */
export type ClimateNormals = { station: string; tempAvg: number | null; tempMaxSummer: number | null; tempMinWinter: number | null; rainMm: number | null; sunHours: number | null; fields: string[] };

const val = (r: Record<string, unknown> | undefined, ...re: RegExp[]) => {
  if (!r) return null;
  for (const p of re) {
    const k = Object.keys(r).find((x) => p.test(x));
    if (k != null) { const n = Number(String(r[k]).replace(",", ".")); if (Number.isFinite(n)) return n; }
  }
  return null;
};

export function parseNormals(station: string, rows: Record<string, unknown>[]): ClimateNormals {
  const month = (m: string) => rows.find((r) => String(r.mes ?? r.month ?? "").replace(/^0/, "") === m);
  const year = month("13");
  return {
    station,
    tempAvg: val(year, /^t_?med(_md)?$/i, /^tm_?mes(_md)?$/i, /^t_?med/i, /^tm_?mes/i),
    tempMaxSummer: val(month("8"), /^t_?max(_md)?$/i, /^tm_?max(_md)?$/i, /^t_?max/i, /^tm_?max/i),
    tempMinWinter: val(month("1"), /^t_?min(_md)?$/i, /^tm_?min(_md)?$/i, /^t_?min/i, /^tm_?min/i),
    rainMm: val(year, /^p_?mes(_md)?$/i, /^p_?mes/i, /^prec/i),
    sunHours: val(year, /^inso(_md)?$/i, /^inso/i),
    fields: Object.keys(year ?? rows[0] ?? {}).slice(0, 40),
  };
}

export async function climateNormals(station = "0201D"): Promise<ClimateNormals | null> {
  const key = process.env.AEMET_API_KEY;
  if (!key) return null;
  return cached("aemet-normales", station, 24 * 90, async () => {
    const meta = JSON.parse(await fetchText("aemet", `https://opendata.aemet.es/opendata/api/valores/climatologicos/normales/estacion/${station}?api_key=${encodeURIComponent(key)}`, { timeoutMs: 15_000 }));
    if (!meta.datos) throw new Error(`AEMET: ${meta.descripcion ?? "sin datos"}`);
    const rows = JSON.parse(await fetchText("aemet", meta.datos, { timeoutMs: 15_000 })) as Record<string, unknown>[];
    return parseNormals(station, rows);
  });
}

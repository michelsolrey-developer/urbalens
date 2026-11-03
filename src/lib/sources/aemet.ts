import "server-only";
import { cached, fetchText } from "./http";

/**
 * AEMET OpenData: valores climatológicos normales 1991-2020. Requiere AEMET_API_KEY (gratuita en opendata.aemet.es).
 * Estación 0201D = Barcelona (ciudad).
 */
export type ClimateNormals = { station: string; tempAvg: number | null; tempMaxSummer: number | null; tempMinWinter: number | null; rainMm: number | null; sunHours: number | null };

export async function climateNormals(station = "0201D"): Promise<ClimateNormals | null> {
  const key = process.env.AEMET_API_KEY;
  if (!key) return null;
  return cached("aemet-normales", station, 24 * 90, async () => {
    const meta = JSON.parse(await fetchText("aemet", `https://opendata.aemet.es/opendata/api/valores/climatologicos/normales/estacion/${station}?api_key=${encodeURIComponent(key)}`, { timeoutMs: 15_000 }));
    if (!meta.datos) throw new Error(`AEMET: ${meta.descripcion ?? "sin datos"}`);
    const rows = JSON.parse(await fetchText("aemet", meta.datos, { timeoutMs: 15_000 })) as Record<string, string>[];
    const v = (r: Record<string, string> | undefined, k: string) => (r && r[k] != null ? Number(String(r[k]).replace(",", ".")) : null);
    const year = rows.find((r) => r.mes === "13");
    const aug = rows.find((r) => r.mes === "8"), jan = rows.find((r) => r.mes === "1");
    return { station, tempAvg: v(year, "t_med_md"), tempMaxSummer: v(aug, "t_max_md"), tempMinWinter: v(jan, "t_min_md"), rainMm: v(year, "p_mes_md"), sunHours: v(year, "inso_md") };
  });
}

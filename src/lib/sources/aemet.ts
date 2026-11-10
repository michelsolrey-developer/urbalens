import "server-only";
import { cached, fetchText } from "./http";

/**
 * AEMET OpenData: valores climatológicos normales 1991-2020. Requiere AEMET_API_KEY (gratuita en opendata.aemet.es).
 * Se usa la estación principal (sinóptica) más cercana al inmueble que tenga normales; 0201D es Barcelona.
 * Los campos se detectan por patrón y se guardan en `fields` para poder verificarlos en source_cache.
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

/** «412342N» / «021000W» (grados, minutos, segundos y hemisferio) → grados decimales. */
export function parseDms(v: unknown): number | null {
  const m = /^(\d{2,3})(\d{2})(\d{2})([NSEW])$/i.exec(String(v ?? "").trim());
  if (!m) return null;
  const deg = Number(m[1]) + Number(m[2]) / 60 + Number(m[3]) / 3600;
  return /[SW]/i.test(m[4]) ? -deg : deg;
}

export type Station = { id: string; name: string; lat: number; lon: number; synoptic: boolean };

export function parseStations(rows: Record<string, unknown>[]): Station[] {
  return rows.flatMap((r) => {
    const lat = parseDms(r.latitud), lon = parseDms(r.longitud);
    const id = String(r.indicativo ?? "").trim();
    return lat == null || lon == null || !id ? [] : [{ id, name: String(r.nombre ?? id).trim(), lat, lon, synoptic: !!String(r.indsinop ?? "").trim() }];
  });
}

const km = (aLat: number, aLon: number, bLat: number, bLon: number) => {
  const r = Math.PI / 180, x = (bLon - aLon) * r * Math.cos(((aLat + bLat) / 2) * r), y = (bLat - aLat) * r;
  return Math.sqrt(x * x + y * y) * 6371;
};

/** Estaciones principales (con indicativo sinóptico) ordenadas por distancia, hasta `maxKm`. */
export function nearestStations(list: Station[], lat: number, lon: number, n = 3, maxKm = 60): (Station & { km: number })[] {
  return list.filter((s) => s.synoptic).map((s) => ({ ...s, km: km(lat, lon, s.lat, s.lon) })).filter((s) => s.km <= maxKm).sort((a, b) => a.km - b.km).slice(0, n);
}

async function stations(): Promise<Station[]> {
  const key = process.env.AEMET_API_KEY;
  if (!key) return [];
  return cached("aemet-estaciones", "todas", 24 * 30, async () => {
    const meta = JSON.parse(await fetchText("aemet", `https://opendata.aemet.es/opendata/api/valores/climatologicos/inventarioestaciones/todasestaciones?api_key=${encodeURIComponent(key)}`, { timeoutMs: 15_000 }));
    if (!meta.datos) throw new Error(`AEMET: ${meta.descripcion ?? "sin datos"}`);
    return parseStations(JSON.parse(await fetchText("aemet", meta.datos, { timeoutMs: 20_000 })) as Record<string, unknown>[]);
  });
}

/** Normales de la estación principal más cercana al punto (prueba hasta tres). */
export async function climateNear(lat: number, lon: number): Promise<(ClimateNormals & { stationName: string; km: number }) | null> {
  for (const st of nearestStations(await stations(), lat, lon)) {
    const n = await climateNormals(st.id).catch(() => null);
    if (n && n.tempAvg != null) return { ...n, stationName: st.name, km: Math.round(st.km) };
  }
  return null;
}

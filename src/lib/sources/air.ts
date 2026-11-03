import "server-only";
import { cached } from "./http";
import { soda, SODA, num } from "./soda";

/**
 * Calidad del aire: estaciones automáticas de la XVPCA (Generalitat) en Barcelona.
 * Media de los últimos 30 días de NO₂ y PM10 en la estación más cercana.
 */
export type AirReading = { station: string; distanceM: number; no2: number | null; pm10: number | null; days: number; to: string };

type Row = Record<string, string> & { latitud: string; longitud: string };

const haversine = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const R = 6_371_000, toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat), dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
export { haversine };

export function dailyMean(r: Record<string, string>): number | null {
  const v = Array.from({ length: 24 }, (_, i) => num(r[`h${String(i + 1).padStart(2, "0")}`])).filter((x): x is number => x != null);
  return v.length >= 12 ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export async function airNear(lat: number, lon: number, today = new Date()): Promise<AirReading | null> {
  const since = new Date(today.getTime() - 30 * 86_400_000).toISOString().slice(0, 10);
  const rows = await cached("xvpca", since, 24, () =>
    soda<Row>(SODA.qualitatAireAutomatic, {
      select: "nom_estacio,data,contaminant,latitud,longitud," + Array.from({ length: 24 }, (_, i) => `h${String(i + 1).padStart(2, "0")}`).join(","),
      where: `municipi='Barcelona' AND data >= '${since}T00:00:00' AND contaminant in ('NO2','PM10')`,
      limit: 5000,
    }, 20_000),
  );
  if (!rows.length) return null;
  const stations = new Map<string, { lat: number; lon: number }>();
  for (const r of rows) if (!stations.has(r.nom_estacio)) stations.set(r.nom_estacio, { lat: Number(r.latitud), lon: Number(r.longitud) });
  const [name, pos] = [...stations.entries()].sort((a, b) => haversine({ lat, lon }, a[1]) - haversine({ lat, lon }, b[1]))[0];
  const mine = rows.filter((r) => r.nom_estacio === name);
  const avg = (c: string) => {
    const v = mine.filter((r) => r.contaminant === c).map(dailyMean).filter((x): x is number => x != null);
    return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null;
  };
  return { station: name, distanceM: Math.round(haversine({ lat, lon }, pos)), no2: avg("NO2"), pm10: avg("PM10"), days: new Set(mine.map((r) => r.data)).size, to: mine.map((r) => r.data).sort().at(-1)?.slice(0, 10) ?? "" };
}

/** Valores guía anuales de la OMS (2021): NO₂ 10 µg/m³, PM10 15 µg/m³. Límite anual UE vigente: 40 µg/m³ ambos. */
export const AIR_GUIDES = { no2: { who: 10, eu: 40 }, pm10: { who: 15, eu: 40 } };

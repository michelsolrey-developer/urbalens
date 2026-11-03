import "server-only";
import { fetchRetry } from "@/lib/sources/http";
import type { Db, JobResult } from "./types";
import { upsertBatches } from "./types";

/* -------------------------------------------------------------------------- */
/* Equipamientos y transporte desde OpenStreetMap (Overpass)                    */
/* -------------------------------------------------------------------------- */

const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const BCN_BBOX = "41.317,2.052,41.468,2.229";

/** Clasificación propia de las etiquetas OSM en las categorías del informe. */
export function osmKind(tags: Record<string, string>): string | null {
  if (tags.station === "subway" || (tags.railway === "station" && /subway|metro/i.test(tags.subway ?? tags.network ?? tags.station ?? ""))) return "metro";
  if (tags.railway === "station" || tags.railway === "halt") return "tren";
  if (tags.railway === "tram_stop") return "tranvia";
  if (tags.amenity === "school") return "escuela";
  if (tags.amenity === "kindergarten") return "escuela_infantil";
  if (tags.amenity === "hospital") return "hospital";
  if (tags.amenity === "clinic" || tags.amenity === "doctors" || tags.healthcare === "centre") return "centro_salud";
  if (tags.amenity === "pharmacy") return "farmacia";
  if (tags.amenity === "marketplace") return "mercado";
  if (tags.amenity === "library") return "biblioteca";
  if (tags.leisure === "park") return "parque";
  if (tags.leisure === "sports_centre") return "polideportivo";
  if (tags.shop === "supermarket") return "supermercado";
  return null;
}

type OsmEl = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

export async function ingestOsm(db: Db): Promise<JobResult> {
  const q = `[out:json][timeout:180];(
    nwr[amenity~"^(school|kindergarten|hospital|clinic|doctors|pharmacy|marketplace|library)$"](${BCN_BBOX});
    nwr[healthcare=centre](${BCN_BBOX});
    nwr[leisure~"^(park|sports_centre)$"](${BCN_BBOX});
    nwr[shop=supermarket](${BCN_BBOX});
    node[railway~"^(station|halt|tram_stop)$"](${BCN_BBOX});
    node[station=subway](${BCN_BBOX});
  );out center tags;`;
  let json: { elements: OsmEl[] } | null = null, lastErr: unknown;
  for (const url of OVERPASS) {
    try {
      const res = await fetchRetry("overpass", url, { method: "POST", body: new URLSearchParams({ data: q }), timeoutMs: 200_000, tries: 4 });
      json = await res.json();
      break;
    } catch (e) { lastErr = e; }
  }
  if (!json) throw lastErr instanceof Error ? lastErr : new Error("Overpass no disponible");
  const rows = json.elements.flatMap((e) => {
    const tags = e.tags ?? {};
    const kind = osmKind(tags);
    const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon;
    if (!kind || lat == null || lon == null) return [];
    const name = tags.name ?? tags["name:ca"] ?? tags["name:es"];
    if (!name && kind !== "farmacia" && kind !== "parque") return [];
    return [{ id: `osm:${e.type}/${e.id}`, kind, name: name ?? (kind === "farmacia" ? "Farmacia" : "Parque"), lat, lon, geom: `SRID=4326;POINT(${lon} ${lat})`, source: "OpenStreetMap (ODbL)", raw: { tags }, updated_at: new Date().toISOString() }];
  });
  await upsertBatches(db, "pois", rows);
  return { rows: rows.length };
}

/* -------------------------------------------------------------------------- */
/* TMB (metro y bus) · requiere TMB_APP_ID y TMB_APP_KEY (registro gratuito)    */
/* -------------------------------------------------------------------------- */

export async function ingestTmb(db: Db): Promise<JobResult> {
  const id = process.env.TMB_APP_ID, key = process.env.TMB_APP_KEY;
  if (!id || !key) return { rows: 0, detail: "Sin clave: añade TMB_APP_ID y TMB_APP_KEY (developer.tmb.cat)" };
  const url = `https://api.tmb.cat/v1/transit/estacions?app_id=${encodeURIComponent(id)}&app_key=${encodeURIComponent(key)}`;
  const json = (await (await fetchRetry("tmb", url, { timeoutMs: 60_000 })).json()) as { features: { id: string; geometry: { coordinates: [number, number] }; properties: { NOM_ESTACIO: string; CODI_ESTACIO?: number; PICTO?: string } }[] };
  const rows = json.features.map((f) => ({
    id: `tmb:${f.properties.CODI_ESTACIO ?? f.id}`, kind: "metro", name: f.properties.NOM_ESTACIO, lat: f.geometry.coordinates[1], lon: f.geometry.coordinates[0],
    geom: `SRID=4326;POINT(${f.geometry.coordinates[0]} ${f.geometry.coordinates[1]})`, source: "TMB", raw: { lines: f.properties.PICTO ?? null }, updated_at: new Date().toISOString(),
  }));
  await upsertBatches(db, "pois", rows);
  return { rows: rows.length };
}

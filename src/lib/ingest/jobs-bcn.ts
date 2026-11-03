import "server-only";
import { DATASETS, downloadBytes, downloadRows, latestCsv, latestResource, mapPremise, mapTouristFlat } from "@/lib/sources/bcn-opendata";
import { readGpkg } from "@/lib/sources/gpkg";
import { guessTransform, roughCentroid, toMultiPolygonWkt, toWkt, type Geom } from "@/lib/sources/geo";
import type { Db, JobResult } from "./types";
import { upsertBatches } from "./types";

const now = () => new Date().toISOString();

/* Pisos turísticos y locales en planta baja (CSV) */

async function csvJob(db: Db, dataset: string, table: string, map: (r: Record<string, string>, i: number) => Record<string, unknown> | null): Promise<JobResult> {
  const res = await latestCsv(dataset);
  const rows = await downloadRows(res.url);
  const mapped = rows.map(map).filter(Boolean) as Record<string, unknown>[];
  const unique = [...new Map(mapped.map((r) => [r.id as string, r])).values()];
  await upsertBatches(db, table, unique);
  return { rows: unique.length, detail: `${rows.length} filas en ${res.name}` };
}

export const ingestTouristFlats = (db: Db) => csvJob(db, DATASETS.touristFlats, "tourist_flats", mapTouristFlat);
export const ingestPremises = (db: Db) => csvJob(db, DATASETS.premises, "ground_floor_premises", mapPremise);

/* GeoPackages del Ajuntament (EPSG:25831) */

const n = (v: unknown) => (v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null);
const pick = (o: Record<string, unknown>, re: RegExp) => { const k = Object.keys(o).find((key) => re.test(key)); return k ? o[k] : undefined; };

async function gpkgRows(dataset: string, name?: RegExp) {
  const res = await latestResource(dataset, /gpkg/i, name);
  const { rows, table } = await readGpkg(await downloadBytes(res.url));
  return { rows: rows.filter((r): r is { props: Record<string, unknown>; geom: Geom } => !!r.geom), resource: res.name, table };
}

/** Densidad de viviendas de uso turístico por manzana. */
export async function ingestHutDensity(db: Db): Promise<JobResult> {
  const { rows, resource } = await gpkgRows(DATASETS.hutDensity);
  const out = rows.flatMap((r, i) => {
    const wkt = toMultiPolygonWkt(r.geom, guessTransform(r.geom));
    if (!wkt) return [];
    const id = String(pick(r.props, /^(id|codi|illa|fid)/i) ?? i);
    return [{ id: `hut-illa:${id}`, kind: "hut_density", name: null, props: r.props, geom: `SRID=4326;${wkt}`, source: `Open Data BCN · ${resource}`, updated_at: now() }];
  });
  await db.from("zones").delete().eq("kind", "hut_density");
  await upsertBatches(db, "zones", out, 300);
  return { rows: out.length, detail: resource };
}

/** Zona de Bajas Emisiones (perímetro). */
export async function ingestZbe(db: Db): Promise<JobResult> {
  const { rows, resource } = await gpkgRows(DATASETS.zbe);
  const out = rows.flatMap((r, i) => {
    const wkt = toMultiPolygonWkt(r.geom, guessTransform(r.geom));
    return wkt ? [{ id: `zbe:${i}`, kind: "zbe", name: String(pick(r.props, /ambit|nom|name|desc/i) ?? "ZBE Barcelona"), props: r.props, geom: `SRID=4326;${wkt}`, source: `Open Data BCN · ${resource}`, updated_at: now() }] : [];
  });
  await db.from("zones").delete().eq("kind", "zbe");
  await upsertBatches(db, "zones", out, 50);
  return { rows: out.length, detail: resource };
}

/** Ruido por tramo de calle (Mapa estratègic de soroll): Ld, Le, Ln y Lden totales. */
export async function ingestNoise(db: Db): Promise<JobResult> {
  const { rows, resource } = await gpkgRows(DATASETS.noiseStreets, /total|tramer/i);
  const out = rows.map((r, i) => {
    const t = guessTransform(r.geom);
    const g = r.geom.type === "Point" || r.geom.type === "LineString" || r.geom.type === "MultiLineString" || r.geom.type === "Polygon" || r.geom.type === "MultiPolygon" ? r.geom : ({ type: "Point", coords: roughCentroid(r.geom) } as Geom);
    return {
      id: `soroll:${String(pick(r.props, /^(id|fid|codi|tram)/i) ?? i)}`,
      lden: n(pick(r.props, /lden/i)), ld: n(pick(r.props, /^(ld|.*_ld|.*dia)$/i)), le: n(pick(r.props, /^(le|.*_le|.*vespre)$/i)), ln: n(pick(r.props, /^(ln|.*_ln|.*nit)$/i)),
      props: r.props, geom: `SRID=4326;${toWkt(g, t)}`, source: `Open Data BCN · ${resource}`, updated_at: now(),
    };
  });
  await upsertBatches(db, "noise_segments", out, 400);
  return { rows: out.length, detail: resource };
}

/** Sensores de la red municipal de ruido. */
export async function ingestNoiseSensors(db: Db): Promise<JobResult> {
  const res = await latestCsv(DATASETS.noiseSensors);
  const rows = await downloadRows(res.url);
  const { rowLatLon } = await import("@/lib/sources/bcn-opendata");
  const out = rows.flatMap((r, i) => {
    const ll = rowLatLon(r);
    if (!ll) return [];
    return [{ id: `soroll-sensor:${r.Id_Instal ?? r.ID ?? i}`, kind: "sensor_soroll", name: String(r.Nom_Carrer ?? r.Nom ?? r.Descripcio ?? "Sensor de ruido"), lat: ll.lat, lon: ll.lon, geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`, source: "Open Data BCN · xarxa de soroll", raw: r, updated_at: now() }];
  });
  await upsertBatches(db, "pois", out);
  return { rows: out.length };
}

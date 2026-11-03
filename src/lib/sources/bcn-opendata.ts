import "server-only";
import Papa from "papaparse";
import { fetchText } from "./http";
import { utm31ToWgs84 } from "./utm";

/** Open Data BCN (CKAN). Licencia CC BY 4.0. */
const CKAN = "https://opendata-ajuntament.barcelona.cat/data/api/3/action";

type Resource = { url: string; format: string; name: string; created?: string; last_modified?: string };

/** Devuelve el recurso CSV más reciente de un dataset. */
export async function latestCsv(datasetId: string): Promise<Resource> {
  const json = JSON.parse(await fetchText("opendata-bcn", `${CKAN}/package_show?id=${encodeURIComponent(datasetId)}`, { timeoutMs: 20_000 }));
  const res = (json.result?.resources ?? []) as Resource[];
  const csvs = res.filter((r) => /csv/i.test(r.format) || /\.csv(\.zip)?$/i.test(r.url)).filter((r) => !/\.zip$/i.test(r.url));
  if (!csvs.length) throw new Error(`El dataset ${datasetId} no tiene CSV`);
  csvs.sort((a, b) => String(b.last_modified ?? b.created ?? b.name).localeCompare(String(a.last_modified ?? a.created ?? a.name)));
  return csvs[0];
}

export async function downloadRows(url: string): Promise<Record<string, string>[]> {
  const text = await fetchText("opendata-bcn", url, { timeoutMs: 60_000 });
  const parsed = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), { header: true, skipEmptyLines: true });
  return parsed.data;
}

const pick = (row: Record<string, string>, ...patterns: RegExp[]) => {
  for (const p of patterns) {
    const k = Object.keys(row).find((key) => p.test(key));
    if (k && row[k] !== undefined && row[k] !== "") return row[k];
  }
  return undefined;
};

/** Saca lat/lon de una fila, ya venga en grados o en UTM ETRS89 31N (habitual en Open Data BCN). */
export function rowLatLon(row: Record<string, string>): { lat: number; lon: number } | null {
  const num = (v?: string) => (v == null ? NaN : Number(String(v).replace(",", ".")));
  const lat = num(pick(row, /^lat/i, /latitud/i));
  const lon = num(pick(row, /^lon/i, /^lng/i, /longitud/i));
  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
  const x = num(pick(row, /utm.?x/i, /^x$/i, /coord.?x/i, /etrs89.?x/i));
  const y = num(pick(row, /utm.?y/i, /^y$/i, /coord.?y/i, /etrs89.?y/i));
  if (Number.isFinite(x) && Number.isFinite(y) && x > 100_000 && y > 4_000_000) return utm31ToWgs84(x, y);
  return null;
}

export function mapTouristFlat(row: Record<string, string>, i: number) {
  const ll = rowLatLon(row);
  if (!ll) return null;
  const id = pick(row, /expedient/i, /registre/i, /^n_?rtc/i, /^codi/i, /^id/i) ?? `row-${i}`;
  const street = pick(row, /nom.?carrer/i, /carrer/i, /adre/i, /street/i) ?? "";
  const number = pick(row, /num(ero)?.?(policia|portal)?$/i, /^num/i) ?? "";
  return {
    id: String(id),
    address: `${street} ${number}`.trim() || null,
    lat: ll.lat, lon: ll.lon,
    geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`,
    raw: row,
    updated_at: new Date().toISOString(),
  };
}

export function mapPremise(row: Record<string, string>, i: number) {
  const ll = rowLatLon(row);
  if (!ll) return null;
  return {
    id: String(pick(row, /^id/i, /codi.?local/i) ?? `row-${i}`),
    activity: pick(row, /nom.?activitat/i, /activitat/i, /activity/i) ?? null,
    activity_group: pick(row, /sector/i, /grup/i, /group/i) ?? null,
    status: pick(row, /estat/i, /actiu/i, /status/i) ?? null,
    lat: ll.lat, lon: ll.lon,
    geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`,
    raw: row,
    updated_at: new Date().toISOString(),
  };
}

export const DATASETS = {
  touristFlats: "habitatges-us-turistic",
  premises: "cens-locals-planta-baixa-act-economica",
};

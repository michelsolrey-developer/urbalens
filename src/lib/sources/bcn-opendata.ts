import "server-only";
import Papa from "papaparse";
import { fetchRetry } from "./http";
import { utm31ToWgs84 } from "./utm";

/** Open Data BCN (CKAN). Licencia CC BY 4.0. El portal limita ráfagas: siempre en serie y con reintentos. */
const CKAN = "https://opendata-ajuntament.barcelona.cat/data/api/3/action";

export type Resource = { url: string; format: string; name: string; created?: string; last_modified?: string };

export async function packageResources(datasetId: string): Promise<Resource[]> {
  const res = await fetchRetry("opendata-bcn", `${CKAN}/package_show?id=${encodeURIComponent(datasetId)}`, { timeoutMs: 90_000 });
  const json = await res.json();
  return (json.result?.resources ?? []) as Resource[];
}

const newest = (list: Resource[]) => [...list].sort((a, b) => String(b.last_modified ?? b.created ?? b.name).localeCompare(String(a.last_modified ?? a.created ?? a.name)))[0];

/** Recurso más reciente de un formato (CSV, GPKG, GeoJSON…), opcionalmente filtrado por nombre. */
export async function latestResource(datasetId: string, format: RegExp, name?: RegExp): Promise<Resource> {
  const res = (await packageResources(datasetId)).filter((r) => (format.test(r.format) || format.test(r.url)) && !/\.zip$/i.test(r.url) && (!name || name.test(r.name) || name.test(r.url)));
  if (!res.length) throw new Error(`El dataset ${datasetId} no tiene recursos ${format}`);
  return newest(res);
}

export const latestCsv = (datasetId: string, name?: RegExp) => latestResource(datasetId, /csv/i, name);

/** El portal mezcla UTF-8, UTF-16 (los equipamientos) y Latin-1 (estadísticas antiguas). */
export function decodeText(b: Uint8Array): string {
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b);
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { return new TextDecoder("latin1").decode(b); }
}

export async function downloadText(url: string): Promise<string> {
  const b = new Uint8Array(await (await fetchRetry("opendata-bcn", url, { timeoutMs: 120_000 })).arrayBuffer());
  return decodeText(b).replace(/^﻿/, "");
}

export async function downloadRows(url: string): Promise<Record<string, string>[]> {
  const parsed = Papa.parse<Record<string, string>>(await downloadText(url), { header: true, skipEmptyLines: true, transformHeader: (h) => h.replace(/^﻿/, "").trim() });
  return parsed.data.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, typeof v === "string" ? v.replace(/^﻿/, "") : v])));
}

export async function downloadBytes(url: string): Promise<Uint8Array> {
  return new Uint8Array(await (await fetchRetry("opendata-bcn", url, { timeoutMs: 200_000 })).arrayBuffer());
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
  const lat = num(pick(row, /^lat/i, /latitud/i, /4326.?lat/i));
  const lon = num(pick(row, /^lon/i, /^lng/i, /longitud/i, /4326.?lon/i));
  if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { lat, lon };
  const x = num(pick(row, /utm.?x/i, /^x$/i, /coord.?x/i, /etrs89.?x/i, /25831.?x/i));
  const y = num(pick(row, /utm.?y/i, /^y$/i, /coord.?y/i, /etrs89.?y/i, /25831.?y/i));
  if (Number.isFinite(x) && Number.isFinite(y) && x > 100_000 && y > 4_000_000) return utm31ToWgs84(x, y);
  return null;
}

const titleCase = (s: string) => s.toLocaleLowerCase("ca").replace(/(^|[\s'·-])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase("ca"));
const val = (row: Record<string, string>, key: string) => (row[key] ?? "").trim();

/**
 * Columnas reales (habitatges-us-turistic, nov. 2026): N_EXPEDIENT, TIPUS_CARRER, CARRER, NUM1, LLETRA1,
 * NUM2, LLETRA2, PIS, PORTA, LATITUD_Y, LONGITUD_X, NUMERO_REGISTRE_GENERALITAT…
 */
export function mapTouristFlat(row: Record<string, string>, i: number) {
  const ll = rowLatLon(row);
  if (!ll) return null;
  const id = val(row, "N_EXPEDIENT") || pick(row, /expedient/i, /registre/i, /^id/i) || `row-${i}`;
  const num2 = val(row, "NUM2");
  const number = `${val(row, "NUM1")}${val(row, "LLETRA1")}${num2 ? `-${num2}${val(row, "LLETRA2")}` : ""}`;
  const street = [val(row, "TIPUS_CARRER"), val(row, "CARRER")].filter(Boolean).map(titleCase).join(" ");
  return {
    id: String(id),
    address: [street, number].filter(Boolean).join(" ") || null,
    floor: val(row, "PIS") || null,
    door: val(row, "PORTA") || null,
    lat: ll.lat, lon: ll.lon,
    geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`,
    raw: row,
    updated_at: new Date().toISOString(),
  };
}

/**
 * Columnas reales (cens-locals-planta-baixa, nov. 2026): ID_Global, Nom_Activitat, Nom_Sector_Activitat,
 * Codi_Principal_Activitat (0 = sin actividad), SN_Oci_Nocturn, Referencia_Cadastral (parcela, 14), Latitud, Longitud…
 */
export function mapPremise(row: Record<string, string>, i: number) {
  const ll = rowLatLon(row);
  if (!ll) return null;
  const rc = val(row, "Referencia_Cadastral").toUpperCase();
  return {
    id: String(val(row, "ID_Global") || pick(row, /^id/i) || `row-${i}`),
    activity: val(row, "Nom_Activitat").replace(/\s+/g, " ") || null,
    activity_group: val(row, "Nom_Sector_Activitat") || null,
    status: null,
    parcel_ref: /^[0-9A-Z]{14}$/.test(rc) ? rc : null,
    nightlife: val(row, "SN_Oci_Nocturn") === "Si",
    vacant: val(row, "Codi_Principal_Activitat") === "0",
    lat: ll.lat, lon: ll.lon,
    geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`,
    raw: row,
    updated_at: new Date().toISOString(),
  };
}

/** Plantas de Catastro («01», «BJ», «EN»…) y de Open Data («1», «01», «PRAL») en una forma comparable. */
export function normFloor(f?: string | null): string {
  const s = (f ?? "").trim().toUpperCase();
  if (!s) return "";
  if (/^\d+$/.test(s)) return String(Number(s));
  if (/^(BJ|BX|PB|BAIX)/.test(s)) return "BJ";
  if (/^(EN|ENT)/.test(s)) return "EN";
  if (/^(PR|PPAL|PRAL)/.test(s)) return "PR";
  if (/^(AT|ÀT)/.test(s)) return "AT";
  return s;
}

export const DATASETS = {
  touristFlats: "habitatges-us-turistic",
  premises: "cens-locals-planta-baixa-act-economica",
  hutDensity: "densitat-huts",
  noiseFacades: "facanes-mapa-estrategic-soroll",
  noiseStreets: "tramer-mapa-estrategic-soroll",
  noiseSensors: "xarxasoroll-equipsmonitor-instal",
  zbe: "zbe-ambit",
  works: "obres",
  transports: "transports",
  equipEducation: "equipament-educacio",
  equipHealth: "equipament-sanitat",
  equipMarkets: "equipament-mercats-i-centres-comercials",
  equipLibraries: "culturailleure-bibliotequesimuseus",
  greenSpaces: "espais-verds-publics",
  secondHandPrices: "habitatges-2na-ma",
  householdIncome: "renda-disponible-llars-bcn",
};

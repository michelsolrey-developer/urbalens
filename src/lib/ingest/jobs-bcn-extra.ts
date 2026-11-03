import "server-only";
import { DATASETS, downloadRows, latestCsv, rowLatLon } from "@/lib/sources/bcn-opendata";
import type { Db, JobResult } from "./types";
import { upsertBatches } from "./types";

const now = () => new Date().toISOString();
const key = (row: Record<string, string>, ...re: RegExp[]) => { for (const r of re) { const k = Object.keys(row).find((x) => r.test(x)); if (k) return k; } return undefined; };
const cols = (rows: Record<string, string>[]) => Object.keys(rows[0] ?? {}).slice(0, 30).join(", ");

/* -------------------------------------------------------------------------- */
/* Equipamientos municipales (formato común de Open Data BCN)                   */
/* -------------------------------------------------------------------------- */

/** Categoría del informe según el filtro secundario del Ajuntament. */
export function equipKind(dataset: string, filter: string): string | null {
  const f = filter.toLowerCase();
  if (dataset === DATASETS.equipHealth) return /hospital/.test(f) ? "hospital" : /cap\b|atenció primària|centres d'atenció|primària/.test(f) ? "centro_salud" : /farm/.test(f) ? "farmacia" : null;
  if (dataset === DATASETS.equipEducation) return /bressol|infantil \(0-3\)|0-3/.test(f) ? "escuela_infantil" : /primària|infantil|escola|secundària|institut|batxillerat/.test(f) ? "escuela" : null;
  if (dataset === DATASETS.equipMarkets) return /mercat/.test(f) ? "mercado" : /supermercat/.test(f) ? "supermercado" : null;
  if (dataset === DATASETS.equipLibraries) return /bibliot/.test(f) ? "biblioteca" : null;
  return null;
}

async function equipJob(db: Db, dataset: string): Promise<JobResult> {
  const res = await latestCsv(dataset);
  const rows = await downloadRows(res.url);
  if (!rows.length) return { rows: 0, detail: `${res.name} vacío` };
  const idK = key(rows[0], /^register_id$/i, /^id$/i, /codi/i);
  const nameK = key(rows[0], /^name$/i, /^nom$/i, /equipament/i);
  const filterK = key(rows[0], /secondary_filters_name/i, /filters?_name/i, /categor/i, /tipus/i);
  const out = new Map<string, Record<string, unknown>>();
  for (const r of rows) {
    const id = idK ? r[idK] : undefined, name = nameK ? r[nameK] : undefined;
    if (!id || !name || out.has(id)) continue;
    const kind = equipKind(dataset, filterK ? r[filterK] ?? "" : "");
    const ll = rowLatLon(r);
    if (!kind || !ll) continue;
    out.set(id, { id: `bcn-equip:${id}`, kind, name, lat: ll.lat, lon: ll.lon, geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`, source: `Open Data BCN · ${dataset}`, raw: { filter: filterK ? r[filterK] : null }, updated_at: now() });
  }
  await upsertBatches(db, "pois", [...out.values()]);
  return { rows: out.size, detail: `${rows.length} filas · columnas: ${cols(rows)}` };
}

export async function ingestBcnEquipments(db: Db): Promise<JobResult> {
  let total = 0; const details: string[] = [];
  for (const d of [DATASETS.equipEducation, DATASETS.equipHealth, DATASETS.equipMarkets, DATASETS.equipLibraries]) {
    try { const r = await equipJob(db, d); total += r.rows; details.push(`${d}: ${r.rows}`); }
    catch (e) { details.push(`${d}: error ${e instanceof Error ? e.message.slice(0, 120) : e}`); }
    await new Promise((r) => setTimeout(r, 3000)); // el portal penaliza las ráfagas
  }
  return { rows: total, detail: details.join(" | ") };
}

/* -------------------------------------------------------------------------- */
/* Estaciones de transporte (metro, FGC, Rodalies, tranvía)                     */
/* -------------------------------------------------------------------------- */

export function transportKind(layer: string): string | null {
  const l = layer.toLowerCase();
  if (/metro/.test(l)) return "metro";
  if (/tramvia|tranvia|tram\b/.test(l)) return "tranvia";
  if (/fgc|ferrocarril|renfe|rodalies|tren/.test(l)) return "tren";
  return null;
}

export async function ingestTransports(db: Db): Promise<JobResult> {
  const res = await latestCsv(DATASETS.transports);
  const rows = await downloadRows(res.url);
  if (!rows.length) return { rows: 0 };
  const layerK = key(rows[0], /nom_capa/i, /capa/i, /tipus/i);
  const nameK = key(rows[0], /^equipament$/i, /nom/i, /name/i);
  const idK = key(rows[0], /^codi/i, /^id/i);
  const out = rows.flatMap((r, i) => {
    const kind = transportKind(`${layerK ? r[layerK] : ""} ${nameK ? r[nameK] : ""}`);
    const ll = rowLatLon(r);
    if (!kind || !ll) return [];
    return [{ id: `bcn-transport:${idK ? r[idK] : i}`, kind, name: nameK ? r[nameK] : kind, lat: ll.lat, lon: ll.lon, geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`, source: "Open Data BCN · transports", raw: { layer: layerK ? r[layerK] : null }, updated_at: now() }];
  });
  await upsertBatches(db, "pois", [...new Map(out.map((r) => [r.id, r])).values()]);
  return { rows: out.length, detail: `columnas: ${cols(rows)}` };
}

/* -------------------------------------------------------------------------- */
/* Obras municipales en la vía pública                                          */
/* -------------------------------------------------------------------------- */

export async function ingestWorks(db: Db): Promise<JobResult> {
  const res = await latestCsv(DATASETS.works);
  const rows = await downloadRows(res.url);
  if (!rows.length) return { rows: 0 };
  const r0 = rows[0];
  const titleK = key(r0, /descripci/i, /titol|títol/i, /^nom/i, /obra/i);
  const startK = key(r0, /inici/i, /data/i);
  const endK = key(r0, /final|fi_/i);
  const idK = key(r0, /^id/i, /codi/i, /expedient/i);
  const out = rows.flatMap((r, i) => {
    const ll = rowLatLon(r);
    const title = titleK ? r[titleK] : "";
    if (!ll || !title) return [];
    const date = startK ? (r[startK] ?? "").slice(0, 10) : null;
    return [{ id: `bcn-obra:${idK ? r[idK] : i}`, kind: "licencia", title: title.slice(0, 300), description: endK && r[endK] ? `Hasta ${r[endK].slice(0, 10)}` : "Obra municipal en la vía pública", event_date: /^\d{4}-\d{2}-\d{2}$/.test(date ?? "") ? date : null, url: null, source: "Open Data BCN · obres", scope: "punto", geom: `SRID=4326;POINT(${ll.lon} ${ll.lat})`, raw: r }];
  });
  await upsertBatches(db, "urban_events", [...new Map(out.map((r) => [r.id, r])).values()]);
  return { rows: out.length, detail: `columnas: ${cols(rows)}` };
}

/* -------------------------------------------------------------------------- */
/* Estadísticas por barrio: renta disponible y precio de segunda mano            */
/* -------------------------------------------------------------------------- */

/** Agrega por barrio el último periodo disponible (media de las secciones censales si vienen desagregadas). */
export function aggregateByBarri(rows: Record<string, string>[], valueRe: RegExp) {
  if (!rows.length) return { period: null as string | null, items: [] as { code: string; name: string | null; value: number }[], cols: "" };
  const r0 = rows[0];
  const codeK = key(r0, /codi.?barri/i, /^barri.?codi/i);
  const nameK = key(r0, /nom.?barri/i);
  const yearK = key(r0, /^any$/i, /^year$/i, /any/i);
  const subK = key(r0, /trimestre|semestre|periode/i);
  const valK = Object.keys(r0).find((k) => valueRe.test(k) && rows.slice(0, 20).some((r) => Number.isFinite(Number(String(r[k]).replace(",", ".")))));
  if (!codeK || !valK) return { period: null, items: [], cols: cols(rows) };
  const periodOf = (r: Record<string, string>) => [yearK ? r[yearK] : "", subK ? r[subK] : ""].filter(Boolean).join("-");
  const latest = rows.map(periodOf).sort().at(-1) ?? "";
  const acc = new Map<string, { name: string | null; sum: number; n: number }>();
  for (const r of rows) {
    if (periodOf(r) !== latest) continue;
    const v = Number(String(r[valK]).replace(",", "."));
    if (!Number.isFinite(v)) continue;
    const c = String(Number(r[codeK]) || r[codeK]);
    const a = acc.get(c) ?? { name: nameK ? r[nameK] : null, sum: 0, n: 0 };
    a.sum += v; a.n += 1; acc.set(c, a);
  }
  return { period: latest, items: [...acc.entries()].map(([code, a]) => ({ code, name: a.name, value: a.sum / a.n })), cols: cols(rows) };
}

async function barriStatJob(db: Db, dataset: string, valueRe: RegExp, unit: string): Promise<JobResult> {
  const res = await latestCsv(dataset);
  const rows = await downloadRows(res.url);
  const agg = aggregateByBarri(rows, valueRe);
  if (!agg.period || !agg.items.length) return { rows: 0, detail: `Sin columnas reconocibles · ${agg.cols}` };
  await upsertBatches(db, "barri_stats", agg.items.map((i) => ({ dataset, barri_code: i.code, barri: i.name, period: agg.period, value: Math.round(i.value * 100) / 100, unit, source: `Open Data BCN · ${res.name}`, updated_at: now() })), 500, "dataset,barri_code,period");
  return { rows: agg.items.length, detail: `periodo ${agg.period} · ${res.name}` };
}

export const ingestIncome = (db: Db) => barriStatJob(db, DATASETS.householdIncome, /import|euros|renda|valor/i, "€/persona·año");
export const ingestSecondHand = (db: Db) => barriStatJob(db, DATASETS.secondHandPrices, /preu|euros|import|valor/i, "€");

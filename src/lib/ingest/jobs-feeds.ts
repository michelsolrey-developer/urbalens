import "server-only";
import { XMLParser } from "fast-xml-parser";
import { fetchRetry } from "@/lib/sources/http";
import { soda, SODA, num } from "@/lib/sources/soda";
import type { JobResult, Db } from "./types";
import { upsertBatches } from "./types";

/* -------------------------------------------------------------------------- */
/* Bicing (GBFS público)                                                       */
/* -------------------------------------------------------------------------- */

export async function ingestBicing(db: Db): Promise<JobResult> {
  const res = await fetchRetry("bicing", "https://barcelona.publicbikesystem.net/customer/gbfs/v2/en/station_information", { timeoutMs: 30_000 });
  const json = (await res.json()) as { data: { stations: { station_id: string; name: string; lat: number; lon: number; capacity?: number; physical_configuration?: string }[] } };
  const rows = json.data.stations.map((s) => ({
    id: `bicing:${s.station_id}`,
    kind: "bicing",
    name: s.name,
    lat: s.lat, lon: s.lon,
    geom: `SRID=4326;POINT(${s.lon} ${s.lat})`,
    source: "Bicing · GBFS",
    raw: { capacity: s.capacity ?? null, type: s.physical_configuration ?? null },
    updated_at: new Date().toISOString(),
  }));
  await upsertBatches(db, "pois", rows);
  return { rows: rows.length };
}

/* -------------------------------------------------------------------------- */
/* Contratación pública en Barcelona (Generalitat + Ajuntament · SODA)          */
/* -------------------------------------------------------------------------- */

const DISTRICTS = ["Ciutat Vella", "Eixample", "Sants-Montjuïc", "Les Corts", "Sarrià-Sant Gervasi", "Gràcia", "Horta-Guinardó", "Nou Barris", "Sant Andreu", "Sant Martí"];
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** «0605-Districte de Sarrià - Sant Gervasi-Restauració…» → «Sarrià-Sant Gervasi». */
export function districtFromText(text: string): string | null {
  const t = fold(text).replace(/\s*-\s*/g, "-");
  return DISTRICTS.find((d) => t.includes(fold(d).replace(/\s*-\s*/g, "-"))) ?? null;
}

type ContractRow = {
  codi_expedient?: string; numero_lot?: string; id_intern?: string; objecte_contracte?: string; denominacio?: string;
  tipus_contracte?: string; fase_publicacio?: string; pressupost_licitacio_sense?: string; data_publicacio_anunci?: string;
  data_publicacio_adjudicacio?: string; enllac_publicacio?: { url?: string }; nom_organ?: string; lloc_execucio?: string; resultat?: string;
};

export async function ingestContractsCat(db: Db, today = new Date()): Promise<JobResult> {
  const since = new Date(today.getTime() - 540 * 86_400_000).toISOString().slice(0, 10);
  const rows = await soda<ContractRow>(SODA.contractacioPublica, {
    select: "codi_expedient,numero_lot,id_intern,objecte_contracte,denominacio,tipus_contracte,fase_publicacio,pressupost_licitacio_sense,data_publicacio_anunci,data_publicacio_adjudicacio,enllac_publicacio,nom_organ,lloc_execucio,resultat",
    where: `tipus_contracte='Obres' AND codi_ine10 like '0801930%' AND (data_publicacio_anunci >= '${since}' OR data_publicacio_adjudicacio >= '${since}')`,
    order: "data_publicacio_anunci DESC",
    limit: 5000,
  }, 60_000);
  const out = rows.flatMap((r) => {
    const title = (r.objecte_contracte ?? r.denominacio ?? "").replace(/^\d{4}-/, "").trim();
    if (!title) return [];
    const amount = num(r.pressupost_licitacio_sense);
    const district = districtFromText(`${r.objecte_contracte ?? ""} ${r.nom_organ ?? ""}`);
    // Sin distrito, solo las obras grandes tienen sentido a escala de ciudad.
    if (!district && (amount ?? 0) < 1_000_000) return [];
    if (district && (amount ?? 0) < 15_000) return [];
    return [{
      id: `cat-contract:${r.id_intern ?? `${r.codi_expedient}-${r.numero_lot ?? 0}`}`,
      kind: "licitacion",
      title,
      description: [r.nom_organ, r.fase_publicacio, r.resultat].filter(Boolean).join(" · "),
      event_date: (r.data_publicacio_anunci ?? r.data_publicacio_adjudicacio)?.slice(0, 10) ?? null,
      url: r.enllac_publicacio?.url ?? null,
      source: "Contractació pública · Generalitat",
      scope: district ? "distrito" : "ciudad",
      district,
      amount_eur: amount,
      status: r.fase_publicacio ?? null,
      raw: r,
    }];
  });
  const unique = [...new Map(out.map((r) => [r.id, r])).values()];
  await upsertBatches(db, "urban_events", unique);
  return { rows: unique.length, detail: `${rows.length} contratos de obras leídos` };
}

/* -------------------------------------------------------------------------- */
/* Plataforma de Contratación del Sector Público (ATOM, entes estatales)         */
/* -------------------------------------------------------------------------- */

const PLACSP = "https://contrataciondelestado.es/sindicacion/sindicacion_643/licitacionesPerfilesContratanteCompleto3.atom";
const xml = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", removeNSPrefix: true, isArray: (n) => n === "entry" || n === "link" });

type AtomEntry = {
  id: string; title: string | { "#text": string }; summary?: string | { "#text": string }; updated?: string;
  link?: { "@href": string; "@rel"?: string }[];
  ContractFolderStatus?: {
    ContractFolderStatusCode?: string | { "#text": string };
    LocatedContractingParty?: { Party?: { PartyName?: { Name?: string }; PostalAddress?: { CityName?: string } } };
    ProcurementProject?: {
      Name?: string;
      TypeCode?: string | { "#text": string };
      BudgetAmount?: { EstimatedOverallContractAmount?: number | { "#text": number }; TaxExclusiveAmount?: number | { "#text": number } };
      RealizedLocation?: { CountrySubentity?: string; CountrySubentityCode?: string | { "#text": string } };
    };
  };
};

const PLACSP_STATUS: Record<string, string> = { PRE: "Anuncio previo", PUB: "En plazo", EV: "Pendiente de adjudicación", ADJ: "Adjudicada", RES: "Resuelta", ANUL: "Anulada" };

const txt = (v: unknown): string => (v == null ? "" : typeof v === "object" ? String((v as { "#text"?: unknown })["#text"] ?? "") : String(v));

export function parsePlacspEntries(atom: string): { entries: AtomEntry[]; next: string | null } {
  const feed = xml.parse(atom).feed ?? {};
  const next = (feed.link ?? []).find((l: { "@rel"?: string }) => l["@rel"] === "next")?.["@href"] ?? null;
  return { entries: feed.entry ?? [], next };
}

/**
 * Obras ejecutadas en la provincia de Barcelona (NUTS ES511) y contratadas por un órgano con sede en Barcelona
 * o cuyo título menciona la ciudad. El feed no trae la ciudad de ejecución, solo la provincia.
 */
export function placspToEvent(e: AtomEntry) {
  const cfs = e.ContractFolderStatus;
  const proj = cfs?.ProcurementProject;
  const partyCity = txt(cfs?.LocatedContractingParty?.Party?.PostalAddress?.CityName);
  const nuts = txt(proj?.RealizedLocation?.CountrySubentityCode);
  const type = txt(proj?.TypeCode);
  const title = (txt(e.title) || txt(proj?.Name)).trim();
  if (type !== "3") return null; // 3 = Obras
  if (nuts !== "ES511" || !(/^barcelona$/i.test(partyCity) || /barcelona/i.test(title))) return null;
  const amount = Number(txt(proj?.BudgetAmount?.TaxExclusiveAmount) || txt(proj?.BudgetAmount?.EstimatedOverallContractAmount)) || null;
  const status = txt(cfs?.ContractFolderStatusCode);
  const district = districtFromText(title);
  return {
    id: `placsp:${txt(e.id).split("/").pop()}`,
    kind: "licitacion",
    title,
    description: [txt(cfs?.LocatedContractingParty?.Party?.PartyName?.Name), PLACSP_STATUS[status] ?? status].filter(Boolean).join(" · "),
    event_date: e.updated?.slice(0, 10) ?? null,
    url: e.link?.[0]?.["@href"] ?? null,
    source: "Plataforma de Contratación del Sector Público",
    scope: district ? "distrito" : "ciudad",
    district,
    amount_eur: amount,
    status: PLACSP_STATUS[status] ?? (status || null),
    raw: { partyCity, nuts, type },
  };
}

export async function ingestPlacsp(db: Db, pages = 20): Promise<JobResult> {
  let url: string | null = PLACSP, read = 0;
  const out: NonNullable<ReturnType<typeof placspToEvent>>[] = [];
  for (let i = 0; i < pages && url; i++) {
    const { entries, next } = parsePlacspEntries(await (await fetchRetry("placsp", url, { timeoutMs: 90_000 })).text());
    read += entries.length;
    for (const e of entries) { const ev = placspToEvent(e); if (ev) out.push(ev); }
    url = next;
  }
  // A escala de ciudad solo interesan las obras grandes.
  const unique = [...new Map(out.filter((r) => r.district || (r.amount_eur ?? 0) >= 500_000).map((r) => [r.id, r])).values()];
  await upsertBatches(db, "urban_events", unique);
  return { rows: unique.length, detail: `${read} anuncios leídos en ${pages} páginas` };
}

/* -------------------------------------------------------------------------- */
/* BOE (API de datos abiertos: sumario diario)                                  */
/* -------------------------------------------------------------------------- */

const BOE_RELEVANT = /(urban|planeamiento|plan especial|plan general|expropiaci|obras? de|infraestructura|ferroviari|rodalies|metro|vivienda|alquiler|rehabilitaci)/i;

type BoeItem = { identificador: string; titulo: string; url_html?: string; url_pdf?: { texto?: string } | string };

export function boeItems(json: unknown): BoeItem[] {
  const out: BoeItem[] = [];
  (function walk(x: unknown) {
    if (Array.isArray(x)) return x.forEach(walk);
    if (x && typeof x === "object") {
      const o = x as Record<string, unknown>;
      if (typeof o.identificador === "string" && typeof o.titulo === "string" && /^BOE-[AB]-/.test(o.identificador)) out.push(o as unknown as BoeItem);
      Object.values(o).forEach(walk);
    }
  })(json);
  return out;
}

export async function ingestBoe(db: Db, today = new Date(), days = 5): Promise<JobResult> {
  const out = [] as Record<string, unknown>[];
  for (let i = 0; i < days; i++) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const ymd = d.toISOString().slice(0, 10).replace(/-/g, "");
    try {
      const json = await (await fetchRetry("boe", `https://www.boe.es/datosabiertos/api/boe/sumario/${ymd}`, { timeoutMs: 30_000, headers: { accept: "application/json" }, tries: 2 })).json();
      for (const it of boeItems(json)) {
        if (!/barcelona/i.test(it.titulo) || !BOE_RELEVANT.test(it.titulo)) continue;
        out.push({
          id: `boe:${it.identificador}`, kind: "boletin", title: it.titulo.slice(0, 500), description: "Boletín Oficial del Estado",
          event_date: `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`,
          url: it.url_html ?? `https://www.boe.es/diario_boe/txt.php?id=${it.identificador}`,
          source: "BOE", scope: districtFromText(it.titulo) ? "distrito" : "ciudad", district: districtFromText(it.titulo), raw: { id: it.identificador },
        });
      }
    } catch { /* domingos y festivos no hay sumario */ }
  }
  await upsertBatches(db, "urban_events", out);
  return { rows: out.length, detail: `${days} días revisados` };
}

/* -------------------------------------------------------------------------- */
/* DOGC (normativa del Portal Jurídic de Catalunya · SODA)                      */
/* -------------------------------------------------------------------------- */

export async function ingestDogc(db: Db, today = new Date()): Promise<JobResult> {
  const since = new Date(today.getTime() - 730 * 86_400_000).toISOString().slice(0, 10);
  const rows = await soda<Record<string, string | { url?: string }>>(SODA.normativaDogc, {
    select: "n_mero_de_control,t_tol_de_la_norma,data_de_publicaci_del_diari,rang_de_norma,format_html",
    where: `data_de_publicaci_del_diari >= '${since}' AND (lower(t_tol_de_la_norma) like '%barcelona%') AND (lower(t_tol_de_la_norma) like '%urban%' OR lower(t_tol_de_la_norma) like '%planejament%' OR lower(t_tol_de_la_norma) like '%habitatge%')`,
    order: "data_de_publicaci_del_diari DESC",
    limit: 500,
  }, 40_000);
  const out = rows.map((r) => {
    const title = String(r.t_tol_de_la_norma ?? "");
    return {
      id: `dogc:${r.n_mero_de_control ?? title.slice(0, 60)}`, kind: "boletin", title: title.slice(0, 500), description: `DOGC · ${r.rang_de_norma ?? ""}`.trim(),
      event_date: String(r.data_de_publicaci_del_diari ?? "").slice(0, 10) || null,
      url: (r.format_html as { url?: string } | undefined)?.url ?? null,
      source: "DOGC", scope: districtFromText(title) ? "distrito" : "ciudad", district: districtFromText(title), raw: null,
    };
  });
  await upsertBatches(db, "urban_events", out);
  return { rows: out.length };
}

/* -------------------------------------------------------------------------- */
/* Ayudas (Base de Datos Nacional de Subvenciones)                              */
/* -------------------------------------------------------------------------- */

type BdnsRow = { id: number; numeroConvocatoria: string; descripcion: string; descripcionLeng?: string | null; fechaRecepcion: string; nivel1: string; nivel2: string; nivel3: string };

export const BDNS_RELEVANT_REGION = /(CATALU|BARCELONA|ÀREA METROPOLITANA|AREA METROPOLITANA|ESTATAL|^ESTADO)/i;

export async function ingestBdns(db: Db): Promise<JobResult> {
  // La búsqueda de la BDNS es por frase exacta: palabras sueltas y filtro propio de tema y territorio.
  const terms = ["rehabilitacion", "rehabilitació", "vivienda", "habitatge", "ascensor", "eficiencia energetica"];
  const TOPIC = /rehabilit|habitatge|vivienda|edifici|ascensor|efici[eè]ncia|fa[çc]ana|fachada|lloguer|alquiler/i;
  const out = new Map<string, Record<string, unknown>>();
  for (const t of terms) {
    const url = `https://www.infosubvenciones.es/bdnstrans/api/convocatorias/busqueda?descripcion=${encodeURIComponent(t)}&page=0&pageSize=200`;
    const json = (await (await fetchRetry("bdns", url, { timeoutMs: 40_000 })).json()) as { content: BdnsRow[] };
    for (const r of json.content ?? []) {
      const region = `${r.nivel1} ${r.nivel2} ${r.nivel3}`;
      if (!BDNS_RELEVANT_REGION.test(region) || (r.nivel1 === "LOCAL" && !/BARCELONA/i.test(region))) continue;
      if (!TOPIC.test(`${r.descripcion} ${r.descripcionLeng ?? ""}`)) continue;
      out.set(String(r.id), {
        id: `bdns:${r.id}`, title: r.descripcionLeng || r.descripcion, organ: r.nivel3, level: r.nivel1, region: r.nivel2,
        published: r.fechaRecepcion, url: `https://www.infosubvenciones.es/bdnstrans/GE/es/convocatorias/${r.numeroConvocatoria}`,
        source: "BDNS", raw: r, updated_at: new Date().toISOString(),
      });
    }
  }
  await upsertBatches(db, "subsidies", [...out.values()]);
  return { rows: out.size };
}

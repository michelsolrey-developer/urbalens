/**
 * Importación de cartera desde la exportación del CRM (CSV o texto pegado de una hoja de cálculo).
 * Reconoce cabeceras en castellano, catalán e inglés. Función pura.
 */
import Papa from "papaparse";
import type { AssetInput } from "./service";

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]/g, "");

const HEADERS: Record<keyof AssetInput, string[]> = {
  external_ref: ["referencia", "ref", "id", "codigo", "codi", "reference", "externalref", "refinterna", "refexterna", "idcrm"],
  address: ["direccion", "adreca", "address", "domicilio", "calle", "ubicacion"],
  ref_catastral: ["referenciacatastral", "refcatastral", "catastral", "rc", "cadastral", "referenciacadastral"],
  floor: ["planta", "piso", "pis", "floor"],
  door: ["puerta", "porta", "door"],
  operation: ["operacion", "operacio", "tipooperacion", "operation", "tipo", "regimen"],
  price: ["precio", "preu", "price", "importe", "renta", "alquiler"],
  m2: ["m2", "superficie", "metros", "sqm", "metroscuadrados", "superficieconstruida", "superficieutil"],
  title: ["titulo", "titol", "title", "nombre", "descripcioncorta"],
};

export function mapHeaders(headers: string[]): Partial<Record<keyof AssetInput, string>> {
  const out: Partial<Record<keyof AssetInput, string>> = {};
  // Primero coincidencias exactas, luego parciales; la referencia catastral antes que la referencia interna.
  const order: (keyof AssetInput)[] = ["ref_catastral", "external_ref", "address", "floor", "door", "operation", "price", "m2", "title"];
  for (const exact of [true, false]) for (const field of order) {
    if (out[field]) continue;
    const h = headers.find((x) => !Object.values(out).includes(x) && HEADERS[field].some((c) => (exact ? fold(x) === c : fold(x).includes(c))));
    if (h) out[field] = h;
  }
  return out;
}

const toNum = (v: unknown) => {
  if (v == null || v === "") return null;
  const s = String(v).replace(/[€\s]/g, "").replace(/m2|m²/gi, "");
  // 350.000 / 350.000,50 / 350,000.50 / 350000
  const n = /,\d{1,2}$/.test(s) ? Number(s.replace(/\./g, "").replace(",", ".")) : Number(s.replace(/[.,](?=\d{3}(\D|$))/g, ""));
  return Number.isFinite(n) ? n : null;
};

export function parseCrmCsv(text: string): { rows: AssetInput[]; columns: Partial<Record<keyof AssetInput, string>>; total: number } {
  const parsed = Papa.parse<Record<string, string>>(text.trim().replace(/^﻿/, ""), { header: true, skipEmptyLines: true, delimitersToGuess: [";", ",", "\t", "|"] });
  const columns = mapHeaders(parsed.meta.fields ?? []);
  const get = (r: Record<string, string>, k: keyof AssetInput) => (columns[k] ? r[columns[k]!]?.trim() || null : null);
  const rows = parsed.data.map((r) => ({
    external_ref: get(r, "external_ref"),
    address: get(r, "address"),
    ref_catastral: get(r, "ref_catastral"),
    floor: get(r, "floor"),
    door: get(r, "door"),
    operation: get(r, "operation") as AssetInput["operation"],
    price: toNum(get(r, "price")),
    m2: toNum(get(r, "m2")),
    title: get(r, "title"),
  }));
  return { rows: rows.filter((r) => r.address || r.ref_catastral), columns, total: parsed.data.length };
}

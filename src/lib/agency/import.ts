/**
 * Importación de cartera desde la exportación del CRM (CSV o texto pegado de una hoja de cálculo).
 * Reconoce cabeceras en castellano, catalán e inglés. Función pura.
 */
import Papa from "papaparse";
import { XMLParser } from "fast-xml-parser";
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

/* ------------------------------ Contactos (CSV del CRM) ------------------------------ */

type ContactRow = { full_name: string; email: string | null; phone: string | null; id_doc: string | null; address: string | null; roles: string[]; notes: string | null; external_ref: string | null; marketing_consent: boolean };

const CONTACT_HEADERS: Record<string, string[]> = {
  external_ref: ["id", "idcrm", "codigo", "referencia", "ref"],
  full_name: ["nombrecompleto", "nombre", "nom", "name", "fullname", "cliente", "contacto"],
  last_name: ["apellidos", "cognoms", "apellido", "surname", "lastname"],
  email: ["email", "correo", "correoelectronico", "mail", "emailaddress"],
  phone: ["telefono", "telefon", "movil", "mobil", "phone", "mobile", "tel"],
  id_doc: ["dni", "nie", "nif", "documento", "pasaporte", "iddoc"],
  address: ["direccion", "adreca", "domicilio", "address"],
  roles: ["tipo", "rol", "role", "tipocliente", "categoria"],
  notes: ["notas", "observaciones", "comentarios", "notes"],
  consent: ["consentimiento", "rgpd", "lopd", "marketing", "publicidad", "newsletter"],
};

const ROLE_WORDS: [RegExp, string][] = [[/propiet|vendedor|owner|seller|arrendador/i, "propietario"], [/compr|buyer/i, "comprador"], [/inquil|llogater|tenant|arrendatari/i, "inquilino"], [/aval/i, "avalista"]];

export function parseContactsCsv(text: string): { rows: ContactRow[]; columns: Record<string, string>; total: number } {
  const parsed = Papa.parse<Record<string, string>>(text.trim().replace(/^﻿/, ""), { header: true, skipEmptyLines: true, delimitersToGuess: [";", ",", "\t", "|"] });
  const fields = parsed.meta.fields ?? [];
  const columns: Record<string, string> = {};
  for (const exact of [true, false]) for (const [k, cands] of Object.entries(CONTACT_HEADERS)) {
    if (columns[k]) continue;
    const h = fields.find((x) => !Object.values(columns).includes(x) && cands.some((c) => (exact ? fold(x) === c : fold(x).includes(c))));
    if (h) columns[k] = h;
  }
  const get = (r: Record<string, string>, k: string) => (columns[k] ? r[columns[k]]?.trim() || null : null);
  const rows = parsed.data.map((r) => {
    const roleText = get(r, "roles") ?? "";
    return {
      full_name: [get(r, "full_name"), get(r, "last_name")].filter(Boolean).join(" ").trim(),
      email: get(r, "email"), phone: get(r, "phone"), id_doc: get(r, "id_doc"), address: get(r, "address"),
      roles: ROLE_WORDS.filter(([re]) => re.test(roleText)).map(([, v]) => v),
      notes: get(r, "notes"), external_ref: get(r, "external_ref"),
      marketing_consent: /^(s[ií]|yes|true|1|x)$/i.test(get(r, "consent") ?? ""),
    };
  });
  return { rows: rows.filter((r) => r.full_name.length >= 2), columns, total: parsed.data.length };
}

/* ------------------------------ Feed XML del CRM (Kyero y similares) ------------------------------ */


const NODE_NAMES = ["property", "propiedad", "inmueble", "listing", "item", "ad", "anuncio"];

/** Busca la lista de inmuebles del feed, sea cual sea la raíz. */
function findNodes(obj: unknown, depth = 0): Record<string, unknown>[] {
  if (!obj || typeof obj !== "object" || depth > 5) return [];
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (NODE_NAMES.includes(fold(k))) return (Array.isArray(v) ? v : [v]).filter((x) => x && typeof x === "object") as Record<string, unknown>[];
  }
  for (const v of Object.values(obj as Record<string, unknown>)) {
    const r = findNodes(v, depth + 1);
    if (r.length) return r;
  }
  return [];
}

/** Aplana un nodo un nivel (surface_area.built → surfaceareabuilt) con claves normalizadas. */
function flat(node: Record<string, unknown>, prefix = "", out: Record<string, string> = {}, depth = 0): Record<string, string> {
  for (const [k, v] of Object.entries(node)) {
    const key = fold(prefix + k);
    if (v == null) continue;
    if (typeof v === "object" && !Array.isArray(v) && depth < 2) flat(v as Record<string, unknown>, prefix + k, out, depth + 1);
    else if (typeof v !== "object" && !(key in out)) out[key] = String(v).trim();
  }
  return out;
}

const pickKey = (f: Record<string, string>, cands: string[]) => {
  for (const c of cands) if (f[c]) return f[c];
  for (const c of cands) { const k = Object.keys(f).find((x) => x.includes(c)); if (k && f[k]) return f[k]; }
  return null;
};

/** Inmuebles de un feed XML exportado por el CRM (Kyero v3 u otros con etiquetas parecidas). */
export function parseCrmFeed(xml: string): AssetInput[] {
  const doc = new XMLParser({ ignoreAttributes: true, parseTagValue: false, trimValues: true }).parse(xml);
  return findNodes(doc).map((n) => {
    const f = flat(n);
    const freq = pickKey(f, ["pricefreq", "operacion", "operation", "tipooperacion"]) ?? "";
    const street = pickKey(f, ["address", "direccion", "calle", "street"]);
    const number = pickKey(f, ["streetnumber", "numero", "number"]);
    const town = pickKey(f, ["town", "ciudad", "municipio", "poblacion", "city"]);
    const address = street ? [number && !street.includes(number) ? `${street} ${number}` : street, town].filter(Boolean).join(", ") : pickKey(f, ["locationdetail", "zona"]) ? [pickKey(f, ["locationdetail", "zona"]), town].filter(Boolean).join(", ") : null;
    return {
      external_ref: pickKey(f, ["ref", "referencia", "reference", "id", "codigo"]),
      address,
      ref_catastral: pickKey(f, ["referenciacatastral", "refcatastral", "catastro", "cadastral"]),
      floor: pickKey(f, ["floor", "planta"]),
      door: pickKey(f, ["door", "puerta"]),
      operation: (/month|mes|rent|alquil|lloguer/i.test(freq) ? (/temporada|week|semana/i.test(freq) ? "alquiler_temporada" : "alquiler") : "venta") as AssetInput["operation"],
      price: toNum(pickKey(f, ["price", "precio", "preu"])),
      m2: toNum(pickKey(f, ["surfaceareabuilt", "built", "superficieconstruida", "superficie", "surface", "m2"])),
      title: pickKey(f, ["titlees", "title", "titulo"]),
    };
  }).filter((r) => r.address || r.ref_catastral);
}

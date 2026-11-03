import "server-only";
import { XMLParser } from "fast-xml-parser";
import { fetchText, cached, SourceError } from "./http";

/**
 * Catastro · Oficina Virtual (OVC). Servicios gratuitos de datos NO protegidos.
 * Nunca devuelven titular ni valor catastral.
 * Docs: https://www.catastro.hacienda.gob.es/ws/Webservices_Libres.pdf
 */
const BASE = "https://ovc.catastro.meh.es/ovcservweb/OVCSWLocalizacionRC";
const parser = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false });

export type CatastroUnit = {
  ref: string;           // 20 caracteres
  address: string | null;
  staircase?: string;
  floor?: string;
  door?: string;
  use?: string;
  builtM2?: number;
  yearBuilt?: number;
};

export type CatastroParcel = {
  parcelRef: string;     // 14 caracteres
  address: string | null;
  units: CatastroUnit[];
};

export const RC_REGEX = /^[0-9A-Z]{14}([0-9A-Z]{6})?$/;

export function normalizeRc(s: string) {
  return s.replace(/[\s-]/g, "").toUpperCase();
}

/** Busca recursivamente la primera clave con ese nombre (el XML del Catastro varía según el caso). */
function find(obj: unknown, key: string): unknown {
  if (!obj || typeof obj !== "object") return undefined;
  const o = obj as Record<string, unknown>;
  if (key in o) return o[key];
  for (const v of Object.values(o)) {
    const r = find(v, key);
    if (r !== undefined) return r;
  }
  return undefined;
}
const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
const num = (v: unknown) => {
  const n = Number(String(v ?? "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

function rcFrom(rc: unknown): string {
  const r = (rc ?? {}) as Record<string, string>;
  return [r.pc1, r.pc2, r.car, r.cc1, r.cc2].filter(Boolean).join("");
}

function catastroError(doc: unknown) {
  const err = find(doc, "lerr");
  if (!err) return null;
  const des = find(err, "des");
  return typeof des === "string" ? des : "Error del Catastro";
}

export function parseDnp(xml: string): CatastroParcel {
  const doc = parser.parse(xml);
  const err = catastroError(doc);
  if (err) throw new SourceError("catastro", err);

  const bico = find(doc, "bico");
  if (bico) {
    // Un solo inmueble
    const bi = find(bico, "bi") as Record<string, unknown>;
    const loint = (find(bi, "loint") ?? {}) as Record<string, string>;
    const debi = (find(bi, "debi") ?? {}) as Record<string, string>;
    const ref = rcFrom(find(bi, "rc"));
    const address = (find(bi, "ldt") as string) ?? null;
    return {
      parcelRef: ref.slice(0, 14),
      address,
      units: [{ ref, address, staircase: loint.es, floor: loint.pt, door: loint.pu, use: debi.luso, builtM2: num(debi.sfc), yearBuilt: num(debi.ant) }],
    };
  }
  // Varios inmuebles en la parcela
  const list = asArray(find(doc, "rcdnp") as Record<string, unknown> | Record<string, unknown>[]);
  const units: CatastroUnit[] = list.map((u) => {
    const loint = (find(u, "loint") ?? {}) as Record<string, string>;
    const debi = (find(u, "debi") ?? {}) as Record<string, string>;
    return {
      ref: rcFrom(find(u, "rc")),
      address: null,
      staircase: loint.es, floor: loint.pt, door: loint.pu,
      use: debi.luso, builtM2: num(debi.sfc), yearBuilt: num(debi.ant),
    };
  });
  return { parcelRef: units[0]?.ref.slice(0, 14) ?? "", address: null, units };
}

export async function getByRef(rc: string): Promise<CatastroParcel> {
  const ref = normalizeRc(rc);
  return cached("catastro:dnprc", ref, 24 * 30, async () => {
    const url = `${BASE}/OVCCallejero.asmx/Consulta_DNPRC?Provincia=&Municipio=&RC=${encodeURIComponent(ref)}`;
    return parseDnp(await fetchText("catastro", url));
  });
}

export function parseRcCoor(xml: string): { parcelRef: string; address: string | null } {
  const doc = parser.parse(xml);
  const err = catastroError(doc);
  if (err) throw new SourceError("catastro", err);
  const pc = (find(doc, "pc") ?? {}) as Record<string, string>;
  const parcelRef = `${pc.pc1 ?? ""}${pc.pc2 ?? ""}`;
  if (parcelRef.length !== 14) throw new SourceError("catastro", "No hay parcela catastral en esas coordenadas");
  return { parcelRef, address: (find(doc, "ldt") as string) ?? null };
}

/** Referencia catastral de la parcela en un punto (WGS84). */
export async function getParcelAt(lat: number, lon: number) {
  const key = `${lat.toFixed(6)},${lon.toFixed(6)}`;
  return cached("catastro:rccoor", key, 24 * 30, async () => {
    const url = `${BASE}/OVCCoordenadas.asmx/Consulta_RCCOOR?SRS=EPSG:4326&Coordenada_X=${lon}&Coordenada_Y=${lat}`;
    return parseRcCoor(await fetchText("catastro", url));
  });
}

export function parseCpmrc(xml: string): { lat: number; lon: number } {
  const doc = parser.parse(xml);
  const err = catastroError(doc);
  if (err) throw new SourceError("catastro", err);
  const geo = (find(doc, "geo") ?? {}) as Record<string, string>;
  const lon = Number(geo.xcen), lat = Number(geo.ycen);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) throw new SourceError("catastro", "Sin coordenadas para esa referencia");
  return { lat, lon };
}

/** Coordenadas (WGS84) del centro de la parcela de una referencia. */
export async function getCoordsByRef(rc: string) {
  const ref = normalizeRc(rc).slice(0, 14);
  return cached("catastro:cpmrc", ref, 24 * 90, async () => {
    const url = `${BASE}/OVCCoordenadas.asmx/Consulta_CPMRC?Provincia=&Municipio=&SRS=EPSG:4326&RC=${ref}`;
    return parseCpmrc(await fetchText("catastro", url));
  });
}

/** Elige el inmueble de la parcela que coincide con planta y puerta (p. ej. «3» y «1»). */
export function pickUnit(units: CatastroUnit[], floor?: string, door?: string): CatastroUnit | null {
  const clean = (s?: string) => (s ?? "").replace(/[ºª°\s]/g, "").replace(/^0+(?=\d)/, "").toUpperCase();
  const residential = units.filter((u) => !u.use || /residencial|vivienda/i.test(u.use));
  const pool = residential.length ? residential : units;
  if (!floor && !door) return pool.length === 1 ? pool[0] : null;
  return pool.find((u) => (!floor || clean(u.floor) === clean(floor)) && (!door || clean(u.door) === clean(door))) ?? null;
}

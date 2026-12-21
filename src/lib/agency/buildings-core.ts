/* Edificios y unidades: reglas puras (tienen tests). Lo que se lee del Catastro y lo que se calcula para la pantalla. */
import type { PropertyType } from "./portals-core";

export type CatUnit = { ref: string; staircase?: string; floor?: string; door?: string; use?: string; builtM2?: number; yearBuilt?: number };

const ORD = (n: number) => `${n}.º`;
const clean = (s?: string | null) => (s ?? "").trim().toUpperCase().replace(/^0+(?=\d)/, "");

/** Nombre de la unidad a partir de planta, puerta y escalera del Catastro: «1.º 1.ª», «Bajos 2», «Ático», «Sótano 1 · 4». */
export function unitLabel(u: { staircase?: string | null; floor?: string | null; door?: string | null }): string {
  const f = clean(u.floor);
  const d = clean(u.door);
  let floor: string;
  if (!f) floor = "";
  else if (/^(BJ|BA|PB|B|00|0)$/.test(f)) floor = "Bajos";
  else if (/^(EN|ENT|E)$/.test(f)) floor = "Entresuelo";
  else if (/^(PR|PRL|P)$/.test(f)) floor = "Principal";
  else if (/^(AT|ATI|A)$/.test(f)) floor = "Ático";
  else if (/^(SA|SAT|SB)$/.test(f)) floor = "Sobreático";
  else if (/^-\d+$/.test(f)) floor = `Sótano ${f.slice(1)}`;
  else if (/^S\d+$/.test(f)) floor = `Sótano ${f.slice(1)}`;
  else if (/^\d+$/.test(f)) floor = ORD(Number(f));
  else floor = `Planta ${f}`;
  const door = !d ? "" : /^\d+$/.test(d) ? (/^\d/.test(floor) ? `${Number(d)}.ª` : String(Number(d))) : d;
  const stair = clean(u.staircase);
  const base = [floor, door].filter(Boolean).join(floor.startsWith("Sótano") && door ? " · " : " ") || "Unidad";
  return stair && stair !== "1" && stair !== "T" ? `Esc. ${stair} · ${base}` : base;
}

/** Orden natural de planta para listar: sótanos, bajos, entresuelo, principal, 1.º…, ático, sobreático. */
export function floorRank(floor?: string | null): number {
  const f = clean(floor);
  if (!f) return 500;
  if (/^-\d+$/.test(f)) return -Number(f.slice(1));
  if (/^S\d+$/.test(f)) return -Number(f.slice(1));
  if (/^(BJ|BA|PB|B|00|0)$/.test(f)) return 0;
  if (/^(EN|ENT|E)$/.test(f)) return 0.3;
  if (/^(PR|PRL|P)$/.test(f)) return 0.6;
  if (/^\d+$/.test(f)) return Number(f);
  if (/^(AT|ATI|A)$/.test(f)) return 900;
  if (/^(SA|SAT|SB)$/.test(f)) return 901;
  return 950;
}

/** Tipo de inmueble según el uso del Catastro. «Almacén-Estacionamiento» mezcla garajes y trasteros: decide la superficie. */
export function typeFromUse(use: string | undefined, m2: number | undefined, floor?: string | null): PropertyType {
  const u = (use ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (!u || /residencial|vivienda/.test(u)) return /^(AT|ATI|A)$/.test(clean(floor)) ? "atico" : "piso";
  if (/comercial|industrial|ocio|hosteler/.test(u)) return "local";
  if (/oficina/.test(u)) return "oficina";
  if (/almacen|estacionamiento|aparcamiento/.test(u)) return m2 != null && m2 < 9 ? "trastero" : "garaje";
  if (/suelo/.test(u)) return "terreno";
  return "otro";
}

export const TYPE_GROUP: Record<PropertyType, [string, string]> = {
  piso: ["vivienda", "viviendas"], atico: ["vivienda", "viviendas"], duplex: ["vivienda", "viviendas"], estudio: ["vivienda", "viviendas"],
  casa: ["vivienda", "viviendas"], chalet: ["vivienda", "viviendas"], local: ["local", "locales"], oficina: ["oficina", "oficinas"],
  garaje: ["garaje", "garajes"], trastero: ["trastero", "trasteros"], terreno: ["terreno", "terrenos"], edificio: ["edificio", "edificios"],
  habitacion: ["habitación", "habitaciones"], otro: ["otra", "otras"],
};

/** «7 viviendas · 2 locales», en el orden de más a menos (las habitaciones no cuentan: son parte de su piso). */
export function unitMix(types: (PropertyType | null)[]): string[] {
  const n = new Map<string, number>();
  for (const t of types) { if (t === "habitacion") continue; const g = TYPE_GROUP[t ?? "otro"]; const k = g[1]; n.set(k, (n.get(k) ?? 0) + 1); }
  const sing = new Map(Object.values(TYPE_GROUP).map(([s, p]) => [p, s]));
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([p, c]) => `${c} ${c === 1 ? sing.get(p) : p}`);
}

/* ------------------------------ ITE ------------------------------ */

/**
 * Cuándo es obligatoria la inspección del edificio, por comunidad (información con fuente, no consejo).
 * Cataluña: inspección técnica (IITE) a los 45 años y cada 10 años después (Decreto 67/2015). En el resto de España
 * depende de cada comunidad y ayuntamiento: solo avisamos de las fechas que la agencia anota.
 */
export const ITE_RULES: { provinces: string[]; region: string; firstAge: number; every: number; source: string; url: string }[] = [
  { provinces: ["08", "17", "25", "43"], region: "Cataluña", firstAge: 45, every: 10, source: "Decreto 67/2015 (Generalitat de Catalunya)", url: "https://portaljuridic.gencat.cat/eli/es-ct/d/2015/05/05/67" },
];
export const ITE_SOON_DAYS = 90;

export type IteStatus = { tone: "ok" | "warn" | "no" | ""; text: string; due: string | null };

const addYears = (d: string, n: number) => `${Number(d.slice(0, 4)) + n}${d.slice(4)}`;
const days = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
const year = (d: string) => d.slice(0, 4);

export function iteStatus(b: { province?: string | null; year_built?: number | null; ite_last?: string | null; ite_next?: string | null; ite_result?: string | null }, today: string): IteStatus {
  const rule = ITE_RULES.find((r) => b.province && r.provinces.includes(b.province));
  const due = b.ite_next ?? (b.ite_last && rule ? addYears(b.ite_last, rule.every) : null)
    ?? (!b.ite_last && rule && b.year_built ? `${b.year_built + rule.firstAge}-12-31` : null);
  if (b.ite_result === "desfavorable") return { tone: "no", text: "Desfavorable: hay obras pendientes", due };
  if (due && due < today) return { tone: "no", text: b.ite_last || b.ite_next ? `Caducada (${year(due)})` : "Obligatoria y sin datos", due };
  if (due && days(today, due) <= ITE_SOON_DAYS) return { tone: "warn", text: `Vence en ${Math.max(1, Math.round(days(today, due) / 30))} mes${Math.round(days(today, due) / 30) > 1 ? "es" : ""}`, due };
  if (b.ite_last || b.ite_next) return { tone: "ok", text: due ? `Vigente hasta ${year(due)}` : "Vigente", due };
  if (rule && b.year_built) return { tone: "ok", text: `No obligatoria hasta ${b.year_built + rule.firstAge}`, due };
  return { tone: "", text: "Sin datos", due: null };
}

/* ------------------------------ Habitaciones ------------------------------ */

export type RoomInput = { name: string; m2: number | null; rent: number | null };

/** Valida las habitaciones antes de crearlas. Devuelve el error en español o null. */
export function roomsError(rooms: RoomInput[], flatM2: number | null): string | null {
  if (rooms.length < 2 || rooms.length > 12) return "Pon entre 2 y 12 habitaciones.";
  if (rooms.some((r) => !r.name.trim() || r.name.length > 60)) return "Cada habitación necesita un nombre (hasta 60 letras).";
  if (new Set(rooms.map((r) => r.name.trim().toLowerCase())).size !== rooms.length) return "Hay dos habitaciones con el mismo nombre.";
  if (rooms.some((r) => r.m2 != null && !(r.m2 >= 4 && r.m2 <= 80))) return "La superficie de cada habitación va de 4 a 80 m².";
  if (rooms.some((r) => r.rent != null && !(r.rent > 0 && r.rent <= 10_000))) return "La renta de cada habitación tiene que ser mayor que cero.";
  const sum = rooms.reduce((s, r) => s + (r.m2 ?? 0), 0);
  if (flatM2 && sum > flatM2) return `Las habitaciones suman ${sum} m² y el piso tiene ${flatM2} m².`;
  return null;
}

/**
 * Valor tasado medio de vivienda libre por municipio (Ministerio de Vivienda y Agenda Urbana, tabla 4 del boletín).
 * Municipios de más de 25.000 habitantes, €/m², trimestral. Es lo que valoran las sociedades de tasación para
 * conceder hipotecas, no el precio de venta. Una pestaña por trimestre («T2A2026»).
 */
import { PROVINCE_NAME } from "@/lib/region";

export const VALOR_TASADO_URL = "https://cdn.transportes.gob.es/estadistica/BoletinOnline2/35103500.xls";
export const VALOR_TASADO_SOURCE = "MIVAU · valor tasado de la vivienda";

export type ValorTasadoRow = {
  province_code: string;
  municipality: string;
  mkey: string;
  period: string; // «2026-T2»
  eur_m2: number;
  eur_m2_new: number | null;
  eur_m2_old: number | null;
  appraisals: number | null;
};

/** Minúsculas, sin tildes, sin artículos («Coruña (A)», «L'Hospitalet») ni signos. */
export function norm(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/^\s*(?:(?:el|la|los|las|lo|les|o|a|as|os|es|sa|ses)\s+|[ls]['’]\s*)/i, "")
    .replace(/[^a-z0-9]/g, "");
}
/** Formas posibles de un nombre: entero y cada parte bilingüe («Alicante/Alacant», «Vitoria-Gasteiz»). */
function variants(s: string): string[] {
  const parts = s.split(/[/-]/).map(norm).filter((x) => x.length >= 3);
  return [...new Set([norm(s), ...parts])];
}

const PROVINCES = Object.entries(PROVINCE_NAME).map(([code, name]) => ({ code, keys: variants(name) }));
/** Cómo aparecen algunas provincias en el libro: partidas en dos filas o con erratas. */
const ALIAS: Record<string, string> = { santacruzde: "38", tenerife: "38", valladodid: "47" };
export function provinceFromName(name: string): string | null {
  const v = variants(name);
  const alias = v.map((k) => ALIAS[k]).find(Boolean);
  if (alias) return alias;
  return PROVINCES.find((p) => p.keys.some((k) => v.includes(k)))?.code ?? null;
}

/** El municipio del inmueble (nombre del Catastro) entre los de su provincia. */
export function matchMunicipality<T extends { municipality: string }>(name: string, candidates: T[]): T[] {
  const v = variants(name);
  const n = norm(name);
  // Si encaja con más de un municipio distinto, mejor no dar ninguno.
  const one = (xs: T[]) => (new Set(xs.map((x) => norm(x.municipality))).size === 1 ? xs : []);
  const exact = candidates.filter((c) => norm(c.municipality) === n);
  if (exact.length) return exact;
  const byPart = candidates.filter((c) => variants(c.municipality).some((k) => v.includes(k)));
  if (byPart.length) return one(byPart);
  // «Palma» → «Palma de Mallorca».
  return one(candidates.filter((c) => norm(c.municipality).startsWith(`${n}de`)));
}

/** Miles con punto también en cuatro cifras («3.094»): toLocaleString("es-ES") no los pone. */
export const miles = (n: number, sep = ".") => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, sep);

const QUARTER = ["primer", "segundo", "tercer", "cuarto"];
/** «2026-T2» → «2.º trimestre de 2026». */
export const periodLabel = (p: string) => { const m = /^(\d{4})-T([1-4])$/.exec(p); return m ? `${QUARTER[Number(m[2]) - 1]} trimestre de ${m[1]}` : p; };

/** La cifra para el informe: último trimestre del municipio y su variación interanual. */
/**
 * En el Excel la provincia no siempre está en la primera fila de su grupo (Ames sale bajo Cáceres, Illescas bajo
 * Guadalajara…), así que el municipio se busca primero en su provincia y, si no aparece, en toda la tabla.
 */
export function valorTasadoMetric(rows: Pick<ValorTasadoRow, "province_code" | "municipality" | "period" | "eur_m2" | "appraisals">[], municipality: string, province?: string | null): { label: string; value: string; source: string; note: string; eurM2: number; prevEurM2?: number; appraisals?: number } | null {
  const inProvince = province ? matchMunicipality(municipality, rows.filter((r) => r.province_code === province)) : [];
  const mine = (inProvince.length ? inProvince : matchMunicipality(municipality, rows)).sort((a, b) => b.period.localeCompare(a.period));
  const last = mine[0];
  if (!last) return null;
  const [y, q] = last.period.split("-");
  const prev = mine.find((r) => r.period === `${Number(y) - 1}-${q}`);
  const eur = Number(last.eur_m2);
  const ch = prev ? Math.round(((eur - Number(prev.eur_m2)) / Number(prev.eur_m2)) * 100) : null;
  return {
    label: `Valor tasado medio de la zona (tasaciones para hipoteca) · ${last.municipality.replace(/^(.*) \((.+?)\)$/, (_, a: string, b: string) => `${b}${/'$/.test(b) ? "" : " "}${a}`)}`,
    value: `${miles(eur)} €/m²`,
    source: VALOR_TASADO_SOURCE,
    note: `Media de todo el municipio, ${periodLabel(last.period)}${last.appraisals ? `, ${miles(Number(last.appraisals))} tasaciones` : ""}${ch != null ? `; ${ch >= 0 ? "+" : ""}${ch}% interanual` : ""}. Es lo que valoran los tasadores para conceder hipotecas, no el precio de venta.`,
    eurM2: eur,
    ...(prev ? { prevEurM2: Number(prev.eur_m2) } : {}),
    ...(last.appraisals ? { appraisals: Number(last.appraisals) } : {}),
  };
}

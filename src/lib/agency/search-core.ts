/**
 * Búsqueda del panel: sin acentos, por palabras, en todos los datos de cada registro (y los de sus
 * vínculos). «michel gracia» encuentra el inmueble de Gràcia cuyo propietario se llama Michel.
 */
import { norm } from "./agent-core";

const STOP = new Set(["de", "del", "la", "el", "los", "las", "en", "y", "i", "a", "al", "un", "una", "con", "por", "para"]);

/** Palabras de la búsqueda, normalizadas. Las palabras vacías se ignoran salvo que no quede otra. */
export function tokens(q: string | null | undefined): string[] {
  const all = norm(q).replace(/[^\p{L}\p{N}@.+ºª\s-]/gu, " ").split(/\s+/).map((t) => t.replace(/^[.-]+|[.-]+$/g, "")).filter((t) => t.length >= 1);
  const useful = all.filter((t) => !STOP.has(t) && (t.length >= 2 || /\d/.test(t)));
  return [...new Set(useful.length ? useful : all)].slice(0, 8);
}

const digits = (s: string) => s.replace(/\D/g, "");

/** ¿Están todas las palabras en el texto? Los números largos (teléfonos) se comparan solo por dígitos. */
export function matchAll(haystack: (string | null | undefined)[], ts: string[]): boolean {
  if (!ts.length) return true;
  const h = norm(haystack.filter(Boolean).join(" \n "));
  const hd = digits(h);
  return ts.every((t) => h.includes(t) || (digits(t).length >= 6 && digits(t).length === t.replace(/[\s+]/g, "").length && hd.includes(digits(t).slice(-9))));
}

/** Puntuación sencilla para ordenar: coincidir al principio del nombre pesa más. */
export function score(primary: string | null | undefined, ts: string[]): number {
  const p = norm(primary);
  return ts.reduce((s, t) => s + (p.startsWith(t) ? 3 : p.includes(` ${t}`) ? 2 : p.includes(t) ? 1 : 0), 0);
}

/** Texto seguro para un filtro «ilike» de PostgREST (sin comodines ni separadores). */
export const ilikeSafe = (q: string) => q.replace(/[%,()*\\]/g, " ").trim();

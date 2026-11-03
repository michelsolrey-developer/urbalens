import "server-only";
import { fetchText } from "./http";

/**
 * Dades Obertes de Catalunya (Socrata SODA). Sin clave para volúmenes bajos.
 * https://analisi.transparenciacatalunya.cat/resource/{id}.json?$where=…
 */
const BASE = "https://analisi.transparenciacatalunya.cat/resource";

export const SODA = {
  certificatsEnergetics: "j6ii-t3w2",
  registreTurisme: "t2h3-cgys",
  lloguerMunicipi: "qww9-bvhh",
  qualitatAireAutomatic: "tasf-thgu",
  fetsPenals: "qnyt-emjc",
  contractacioPublica: "ybgg-dgi6",
  normativaDogc: "n6hn-rmy7",
  areesHabitatge: "fftm-v9b6",
} as const;

/** Escapa un literal para SoQL. */
export const soql = (v: string) => `'${v.replace(/'/g, "''")}'`;

export async function soda<T = Record<string, unknown>>(dataset: string, params: Record<string, string | number>, timeoutMs = 15_000): Promise<T[]> {
  const q = new URLSearchParams(Object.fromEntries(Object.entries(params).map(([k, v]) => [k.startsWith("$") ? k : `$${k}`, String(v)])));
  const text = await fetchText("soda", `${BASE}/${dataset}.json?${q}`, { timeoutMs, headers: { accept: "application/json" } });
  return JSON.parse(text) as T[];
}

export const num = (v: unknown) => {
  if (v == null || (typeof v === "string" && v.trim() === "")) return null;
  const n = typeof v === "number" ? v : Number(String(v).replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

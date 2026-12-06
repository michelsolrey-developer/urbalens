import "server-only";
import { VALOR_TASADO_URL } from "@/lib/sources/valor-tasado";
import { parseValorTasado } from "@/lib/sources/valor-tasado-xls";
import type { Db, JobResult } from "./types";
import { upsertBatches } from "./types";

/** Valor tasado medio por municipio: el Excel del Ministerio, últimos cinco trimestres (para la variación interanual). */
export async function ingestValorTasado(db: Db): Promise<JobResult> {
  const res = await fetch(VALOR_TASADO_URL, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Urbalens/1.0)" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`MIVAU respondió ${res.status}`);
  const { rows, unknownProvinces } = parseValorTasado(new Uint8Array(await res.arrayBuffer()));
  if (rows.length < 200) throw new Error(`Solo ${rows.length} filas: ¿ha cambiado el formato del Excel?`);
  const now = new Date().toISOString();
  await upsertBatches(db, "valor_tasado", rows.map((r) => ({ ...r, updated_at: now })), 500, "province_code,mkey,period");
  const last = rows.reduce((a, r) => (r.period > a ? r.period : a), "");
  return { rows: rows.length, detail: `Último trimestre ${last}${unknownProvinces.length ? `; provincias sin reconocer: ${unknownProvinces.join(", ")}` : ""}` };
}

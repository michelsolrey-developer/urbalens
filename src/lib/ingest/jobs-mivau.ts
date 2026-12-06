import "server-only";
import { VALOR_TASADO_URL } from "@/lib/sources/valor-tasado";
import { parseValorTasado } from "@/lib/sources/valor-tasado-xls";
import type { Db, JobResult } from "./types";
import { upsertBatches } from "./types";

/** Valor tasado medio por municipio: el Excel del Ministerio, último trimestre y el del año anterior (para la variación interanual). */
export async function ingestValorTasado(db: Db): Promise<JobResult> {
  const res = await fetch(VALOR_TASADO_URL, { headers: { "User-Agent": "Mozilla/5.0 (compatible; Urbalens/1.0)" }, signal: AbortSignal.timeout(60_000) });
  if (!res.ok) throw new Error(`MIVAU respondió ${res.status}`);
  const parsed = parseValorTasado(new Uint8Array(await res.arrayBuffer()));
  const last = parsed.rows.reduce((a, r) => (r.period > a ? r.period : a), "");
  // Solo el último trimestre y el mismo del año anterior: caben en una consulta (máx. 1.000 filas).
  const keep = [last, `${Number(last.slice(0, 4)) - 1}${last.slice(4)}`];
  const rows = parsed.rows.filter((r) => keep.includes(r.period));
  const unknownProvinces = parsed.unknownProvinces;
  if (rows.length < 200) throw new Error(`Solo ${rows.length} filas: ¿ha cambiado el formato del Excel?`);
  const now = new Date().toISOString();
  await upsertBatches(db, "valor_tasado", rows.map((r) => ({ ...r, updated_at: now })), 500, "province_code,mkey,period");
  const { error } = await db.from("valor_tasado").delete().not("period", "in", `(${keep.join(",")})`);
  if (error) throw new Error(`valor_tasado: ${error.message}`);
  return { rows: rows.length, detail: `Último trimestre ${last}${unknownProvinces.length ? `; provincias sin reconocer: ${unknownProvinces.join(", ")}` : ""}` };
}

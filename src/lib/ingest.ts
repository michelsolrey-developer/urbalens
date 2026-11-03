import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { DATASETS, downloadRows, latestCsv, mapPremise, mapTouristFlat } from "@/lib/sources/bcn-opendata";

type Job = { table: "tourist_flats" | "ground_floor_premises"; dataset: string; map: (r: Record<string, string>, i: number) => Record<string, unknown> | null };

const JOBS: Job[] = [
  { table: "tourist_flats", dataset: DATASETS.touristFlats, map: mapTouristFlat },
  { table: "ground_floor_premises", dataset: DATASETS.premises, map: mapPremise },
];

/** Descarga los datasets de Open Data BCN y los carga en Supabase. Idempotente (upsert por id). */
export async function runIngest() {
  const db = createAdminClient();
  const report: { table: string; source: string; rows: number; loaded: number; skipped: number; error?: string }[] = [];
  for (const job of JOBS) {
    try {
      const res = await latestCsv(job.dataset);
      const rows = await downloadRows(res.url);
      const mapped = rows.map(job.map).filter(Boolean) as Record<string, unknown>[];
      const unique = [...new Map(mapped.map((r) => [r.id as string, r])).values()];
      for (let i = 0; i < unique.length; i += 500) {
        const { error } = await db.from(job.table).upsert(unique.slice(i, i + 500), { onConflict: "id" });
        if (error) throw new Error(error.message);
      }
      report.push({ table: job.table, source: res.url, rows: rows.length, loaded: unique.length, skipped: rows.length - mapped.length });
    } catch (e) {
      report.push({ table: job.table, source: job.dataset, rows: 0, loaded: 0, skipped: 0, error: e instanceof Error ? e.message : String(e) });
    }
  }
  return report;
}

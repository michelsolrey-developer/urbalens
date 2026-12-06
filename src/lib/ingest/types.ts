import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export type Db = SupabaseClient;
export type JobResult = { rows: number; detail?: string };

export type Job = {
  id: string;
  label: string;
  /** Nombre en inglés para la página de fuentes. */
  en: string;
  kind: "CKAN" | "SODA" | "ATOM" | "API" | "GBFS" | "GPKG" | "XLS";
  /** Grupo de ejecución del cron: cada grupo cabe en una función de 300 s. */
  group: "diario" | "semanal-a" | "semanal-b" | "semanal-c";
  run: (db: Db) => Promise<JobResult>;
};

export async function upsertBatches(db: Db, table: string, rows: Record<string, unknown>[], size = 500, onConflict = "id") {
  for (let i = 0; i < rows.length; i += size) {
    const { error } = await db.from(table).upsert(rows.slice(i, i + size), { onConflict });
    if (error) throw new Error(`${table}: ${error.message}`);
  }
}

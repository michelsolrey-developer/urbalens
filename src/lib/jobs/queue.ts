import "server-only";
/**
 * Cola de trabajos duradera en Postgres (tabla agent_jobs). Cada correo, documento o informe es un trabajo:
 * se reintenta solo con espera creciente y nunca se procesa dos veces (dedupe_key).
 * Se ejecuta justo después de encolar (after) y, de respaldo, desde la tarea programada.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { afterFailure } from "./queue-core";

export type Job = { id: number; agency_id: string | null; kind: string; payload: Record<string, unknown>; attempts: number; max_attempts: number };
type Handler = (job: Job) => Promise<void>;
const handlers = new Map<string, Handler>();

export function registerJob(kind: string, fn: Handler) { handlers.set(kind, fn); }

const int = (v: string | undefined, def: number) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : def; };
/** Trabajos simultáneos que admite el sistema (según los workers activos) y por agencia, para no saturar BD ni APIs. */
export const workers = () => int(process.env.AGENT_WORKERS, 10);
export const perAgency = () => int(process.env.AGENT_WORKERS_PER_AGENCY, 3);

/** Encola un trabajo. Si ya existe otro con la misma dedupe_key, no se duplica. */
export async function enqueue(kind: string, payload: Record<string, unknown>, o: { agencyId?: string | null; dedupeKey?: string; runAt?: Date; maxAttempts?: number } = {}) {
  const row = { kind, payload, agency_id: o.agencyId ?? null, dedupe_key: o.dedupeKey ?? null, run_at: (o.runAt ?? new Date()).toISOString(), max_attempts: o.maxAttempts ?? 5 };
  const { error } = await createAdminClient().from("agent_jobs").insert(row);
  if (error && error.code !== "23505") throw new Error(error.message); // 23505: ya estaba en la cola
}

/** Ejecuta los trabajos pendientes, como mucho durante `budgetMs`. */
export async function runDue(o: { limit?: number; budgetMs?: number } = {}) {
  const db = createAdminClient();
  const until = Date.now() + (o.budgetMs ?? 50_000);
  let done = 0, failed = 0;
  while (Date.now() < until) {
    // Capacidad: como mucho AGENT_WORKERS trabajos a la vez en total y AGENT_WORKERS_PER_AGENCY por agencia.
    const { data, error } = await db.rpc("claim_agent_jobs", { p_limit: o.limit ?? 10, p_max_running: workers(), p_per_agency: perAgency() });
    if (error) throw new Error(error.message);
    const jobs = (data ?? []) as Job[];
    if (!jobs.length) break;
    for (const job of jobs) {
      const fn = handlers.get(job.kind);
      try {
        if (!fn) throw new Error(`Trabajo desconocido: ${job.kind}`);
        await fn(job);
        await db.from("agent_jobs").update({ status: "hecho", finished_at: new Date().toISOString(), last_error: null }).eq("id", job.id);
        done++;
      } catch (e) {
        const next = afterFailure(job);
        await db.from("agent_jobs").update({ status: next.status, run_at: next.run_at ?? undefined, last_error: String(e instanceof Error ? e.message : e).slice(0, 500), finished_at: next.status === "fallido" ? new Date().toISOString() : null }).eq("id", job.id);
        failed++;
      }
    }
  }
  return { done, failed };
}

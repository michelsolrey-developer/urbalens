/** Cola de trabajos: partes puras (reintentos). Se prueban en queue.test.ts. */

/** Espera antes del siguiente intento: 1, 4, 16, 64 minutos… (como mucho 6 horas). */
export const backoffMs = (attempts: number) => Math.min(6 * 3_600_000, 60_000 * 4 ** Math.max(0, attempts - 1));

/** Tras un error: reintentar más tarde o darlo por fallido. */
export function afterFailure(job: { attempts: number; max_attempts: number }, now = Date.now()) {
  return job.attempts >= job.max_attempts
    ? { status: "fallido" as const, run_at: null }
    : { status: "pendiente" as const, run_at: new Date(now + backoffMs(job.attempts)).toISOString() };
}

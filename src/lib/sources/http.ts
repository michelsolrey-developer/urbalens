import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export class SourceError extends Error {
  constructor(public source: string, message: string) {
    super(`[${source}] ${message}`);
  }
}

/** fetch con tiempo límite. Las fuentes públicas a veces tardan o caen: nunca bloqueamos el informe entero. */
export async function fetchText(source: string, url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const { timeoutMs = 12_000, ...rest } = init;
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...rest, signal: ctl.signal, cache: "no-store" });
    if (!res.ok) throw new SourceError(source, `HTTP ${res.status} en ${url}`);
    return await res.text();
  } catch (e) {
    if (e instanceof SourceError) throw e;
    throw new SourceError(source, e instanceof Error ? e.message : String(e));
  } finally {
    clearTimeout(t);
  }
}

const RETRY = new Set([429, 502, 503, 504]);

/** Para ingestas: reintenta con espera creciente cuando el servidor está saturado (Open Data BCN da 503). */
export async function fetchRetry(source: string, url: string, init: RequestInit & { timeoutMs?: number; tries?: number } = {}): Promise<Response> {
  const { timeoutMs = 60_000, tries = 4, ...rest } = init;
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...rest, signal: ctl.signal, cache: "no-store" });
      if (res.ok) return res;
      if (!RETRY.has(res.status)) throw new SourceError(source, `HTTP ${res.status} en ${url}`);
      last = new SourceError(source, `HTTP ${res.status} en ${url}`);
    } catch (e) {
      last = e;
      if (e instanceof SourceError && !/HTTP (429|50[234])/.test(e.message)) throw e;
    } finally {
      clearTimeout(t);
    }
    await new Promise((r) => setTimeout(r, 2_000 * 2 ** i));
  }
  throw last instanceof Error ? last : new SourceError(source, String(last));
}

/**
 * Caché en Supabase (tabla source_cache) para no repetir llamadas a Catastro u otras
 * fuentes con el mismo inmueble. `ttlHours` controla la frescura.
 */
export async function cached<T>(source: string, key: string, ttlHours: number, load: () => Promise<T>): Promise<T> {
  const db = createAdminClient();
  const { data } = await db.from("source_cache").select("payload, fetched_at").eq("source", source).eq("key", key).maybeSingle();
  if (data && Date.now() - new Date(data.fetched_at).getTime() < ttlHours * 3_600_000) return data.payload as T;
  const fresh = await load();
  await db.from("source_cache").upsert({ source, key, payload: fresh as unknown as object, fetched_at: new Date().toISOString() });
  return fresh;
}

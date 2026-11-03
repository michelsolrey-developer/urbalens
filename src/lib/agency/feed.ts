import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { parseCrmFeed } from "./import";
import { addAssets, processPending } from "./service";

/**
 * Conexión con el CRM de la agencia por su feed XML (Inmovilla, Witei, Mobilia… suelen exportar en
 * formato Kyero). Se da de alta lo nuevo y se actualiza lo que ya existe por su referencia.
 */
export async function syncFeed(agencyId: string, url: string) {
  const db = createAdminClient();
  const now = new Date().toISOString();
  try {
    if (!/^https:\/\//i.test(url)) throw new Error("El feed debe ser una dirección https.");
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 25_000);
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: "application/xml,text/xml,*/*" } }).finally(() => clearTimeout(t));
    if (!res.ok) throw new Error(`El CRM ha respondido con un error (${res.status}).`);
    const xml = await res.text();
    if (xml.length > 20_000_000) throw new Error("El feed es demasiado grande (más de 20 MB).");
    const rows = parseCrmFeed(xml);
    if (!rows.length) throw new Error("No hemos encontrado inmuebles en el feed. Comprueba que es la exportación XML del CRM.");
    const r = await addAssets(agencyId, rows, { source: "feed", agentId: null });
    await db.from("agencies").update({ feed_url: url, feed_synced_at: now, feed_error: null }).eq("id", agencyId);
    return { ok: true as const, total: rows.length, created: r.ids.length, duplicates: r.duplicates };
  } catch (e) {
    const msg = e instanceof Error ? (e.name === "AbortError" ? "El CRM ha tardado demasiado en responder." : e.message) : "No se ha podido leer el feed.";
    await db.from("agencies").update({ feed_url: url, feed_error: msg }).eq("id", agencyId);
    return { ok: false as const, error: msg };
  }
}

/** Sincronización programada de todas las agencias con feed (cron diario). */
export async function syncAllFeeds() {
  const db = createAdminClient();
  const { data } = await db.from("agencies").select("id, feed_url").not("feed_url", "is", null);
  const out: { id: string; ok: boolean }[] = [];
  for (const a of data ?? []) {
    const r = await syncFeed(a.id, a.feed_url as string);
    out.push({ id: a.id, ok: r.ok });
    if (r.ok) await processPending(a.id, 2);
  }
  return out;
}

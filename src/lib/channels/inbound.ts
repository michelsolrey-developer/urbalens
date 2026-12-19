import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { onGmailPush } from "@/lib/agency/connections";
import { EVENT_JOB, receiveEventWith, type Channel } from "./inbound-core";

const db = () => createAdminClient();

/** Guarda un evento externo si es nuevo y lo deja en la cola. Ver inbound-core. */
export function receiveEvent(channel: Channel, providerEventId: string, payload: Record<string, unknown>) {
  return receiveEventWith({
    insertIfNew: async (row) => {
      const { data, error } = await db().from("channel_events").upsert(row, { onConflict: "channel,provider_event_id", ignoreDuplicates: true }).select("id");
      if (error) throw new Error(error.message);
      return (data?.[0]?.id as number | undefined) ?? null;
    },
    enqueue: (kind, p, o) => enqueue(kind, p, o),
  }, channel, providerEventId, payload);
}

/** Procesa un evento guardado: lo reparte según su origen y lo marca como hecho o con su error. */
registerJob(EVENT_JOB, async (job) => {
  const id = Number(job.payload.eventId);
  const { data: ev } = await db().from("channel_events").select("id, channel, payload, processed_at").eq("id", id).maybeSingle();
  if (!ev || ev.processed_at) return;
  const p = ev.payload as Record<string, unknown>;
  try {
    if (ev.channel === "email" && p.source === "gmail_push") await onGmailPush(String(p.emailAddress), String(p.historyId));
    else throw new Error(`Evento sin manejador: ${ev.channel}/${String(p.source ?? "")}`);
    await db().from("channel_events").update({ processed_at: new Date().toISOString(), error: null }).eq("id", id);
  } catch (e) {
    await db().from("channel_events").update({ error: (e instanceof Error ? e.message : String(e)).slice(0, 500) }).eq("id", id);
    throw e;
  }
});

/** Limpieza diaria: los eventos procesados hace más de 30 días ya no hacen falta. */
export async function purgeChannelEvents() {
  const before = new Date(Date.now() - 30 * 86_400_000).toISOString();
  const { count, error } = await db().from("channel_events").delete({ count: "exact" }).lt("processed_at", before);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

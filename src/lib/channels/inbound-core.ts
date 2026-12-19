/**
 * Entrada única de eventos externos (avisos de Gmail ahora, WhatsApp en la fase 3).
 * Idempotente: el evento se guarda primero con el id del proveedor (único por canal). Si ya estaba, no se
 * hace nada; si es nuevo, se procesa en la cola (con reintentos) y se responde al proveedor al momento.
 */
export type Channel = "email" | "whatsapp";
export type InboundRow = { channel: Channel; provider_event_id: string; payload: Record<string, unknown> };

export type InboundDeps = {
  /** Guarda el evento si no existía. Devuelve su id, o null si ya estaba. */
  insertIfNew: (row: InboundRow) => Promise<number | null>;
  enqueue: (kind: string, payload: Record<string, unknown>, o: { dedupeKey: string }) => Promise<void>;
};

export const EVENT_JOB = "canal.evento";
const ID_RE = /^[A-Za-z0-9:_.\-]{1,200}$/;

export async function receiveEventWith(deps: InboundDeps, channel: Channel, providerEventId: string, payload: Record<string, unknown>) {
  if (!ID_RE.test(providerEventId)) return { status: "invalido" as const };
  const id = await deps.insertIfNew({ channel, provider_event_id: providerEventId, payload });
  if (id == null) return { status: "repetido" as const };
  await deps.enqueue(EVENT_JOB, { eventId: id }, { dedupeKey: `evento:${id}` });
  return { status: "nuevo" as const, id };
}

/** Aviso push de Pub/Sub (Gmail): extrae el id del mensaje y los datos (correo y historyId). */
export function parsePubsubPush(body: unknown): { messageId: string; emailAddress: string; historyId: string } | null {
  const msg = (body as { message?: { data?: unknown; messageId?: unknown; message_id?: unknown } } | null)?.message;
  if (!msg || typeof msg.data !== "string") return null;
  const messageId = String(msg.messageId ?? msg.message_id ?? "");
  if (!messageId) return null;
  try {
    const d = JSON.parse(Buffer.from(msg.data, "base64").toString("utf8")) as { emailAddress?: unknown; historyId?: unknown };
    if (typeof d.emailAddress !== "string" || d.historyId == null) return null;
    return { messageId, emailAddress: d.emailAddress.slice(0, 320), historyId: String(d.historyId).slice(0, 40) };
  } catch {
    return null;
  }
}

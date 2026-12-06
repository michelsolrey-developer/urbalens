import "server-only";
/**
 * Cliente mínimo de Google para la conexión de correo (sin SDK: unas pocas llamadas REST).
 * Solo lectura: perfil, historial de cambios, mensajes y aviso por Pub/Sub.
 */
import { env } from "@/lib/env";
import type { GmailMessage } from "@/lib/mail/parse-core";

const API = "https://gmail.googleapis.com/gmail/v1/users/me";

async function form(url: string, body: Record<string, string>) {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body) });
  const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new GoogleError(String(json.error_description ?? json.error ?? res.statusText), res.status, String(json.error ?? ""));
  return json;
}

export class GoogleError extends Error {
  constructor(message: string, readonly status: number, readonly code = "") { super(message); }
  /** El usuario revocó el acceso o cambió la contraseña: hay que volver a conectar. */
  get revoked() { return this.code === "invalid_grant" || this.status === 401; }
}

/** Cambia el código de la vuelta de Google por los tokens. */
export async function exchangeCode(code: string, redirectUri: string) {
  const j = await form("https://oauth2.googleapis.com/token", { code, client_id: env.googleClientId(), client_secret: env.googleClientSecret(), redirect_uri: redirectUri, grant_type: "authorization_code" });
  return { accessToken: String(j.access_token), refreshToken: j.refresh_token ? String(j.refresh_token) : null, scope: String(j.scope ?? "") };
}

export async function accessToken(refreshToken: string) {
  const j = await form("https://oauth2.googleapis.com/token", { refresh_token: refreshToken, client_id: env.googleClientId(), client_secret: env.googleClientSecret(), grant_type: "refresh_token" });
  return String(j.access_token);
}

export async function revokeToken(token: string) {
  await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(token)}`, { method: "POST" }).catch(() => {});
}

async function get<T>(token: string, path: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { headers: { authorization: `Bearer ${token}` } });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new GoogleError(String((json as { error?: { message?: string } }).error?.message ?? res.statusText), res.status);
  return json as T;
}

export const profile = (token: string) => get<{ emailAddress: string; historyId: string }>(token, "/profile");

/** Ids de los correos que han entrado desde un historyId. Si el historial caducó (404), devuelve null. */
export async function newMessageIds(token: string, startHistoryId: string): Promise<{ ids: string[]; historyId: string } | null> {
  const ids = new Set<string>();
  let page: string | undefined, last = startHistoryId;
  try {
    for (let i = 0; i < 10; i++) {
      const q = new URLSearchParams({ startHistoryId, historyTypes: "messageAdded", labelId: "INBOX", maxResults: "500" });
      if (page) q.set("pageToken", page);
      const r = await get<{ history?: { messagesAdded?: { message: { id: string } }[] }[]; historyId?: string; nextPageToken?: string }>(token, `/history?${q}`);
      for (const h of r.history ?? []) for (const m of h.messagesAdded ?? []) ids.add(m.message.id);
      if (r.historyId) last = r.historyId;
      if (!r.nextPageToken) break;
      page = r.nextPageToken;
    }
  } catch (e) {
    if (e instanceof GoogleError && e.status === 404) return null;
    throw e;
  }
  return { ids: [...ids], historyId: last };
}

/** Correos recientes de la bandeja (primera sincronización o si el historial caducó). */
export async function recentMessageIds(token: string, query = "in:inbox newer_than:2d", max = 50) {
  const r = await get<{ messages?: { id: string }[] }>(token, `/messages?${new URLSearchParams({ q: query, maxResults: String(max) })}`);
  return (r.messages ?? []).map((m) => m.id);
}

export const message = (token: string, id: string) => get<GmailMessage>(token, `/messages/${id}?format=full`);

/** Contenido de un adjunto (base64 estándar, listo para enviarlo a la IA). */
export async function attachment(token: string, messageId: string, attachmentId: string) {
  const r = await get<{ data: string; size: number }>(token, `/messages/${messageId}/attachments/${attachmentId}`);
  return { base64: r.data.replace(/-/g, "+").replace(/_/g, "/"), size: r.size };
}

/** Envía un correo (ya compuesto en RFC 2822) y, si se indica, dentro del hilo original. */
export async function send(token: string, raw: string, threadId?: string | null) {
  const res = await fetch(`${API}/messages/send`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(threadId ? { raw, threadId } : { raw }) });
  const j = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok) throw new GoogleError(j.error?.message ?? res.statusText, res.status);
  return j.id ?? null;
}

/** Pide a Gmail que avise por Pub/Sub de cada correo nuevo (caduca a los 7 días: se renueva a diario). */
export async function watch(token: string, topic: string) {
  const res = await fetch(`${API}/watch`, { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify({ topicName: topic, labelIds: ["INBOX"], labelFilterBehavior: "INCLUDE" }) });
  const j = (await res.json().catch(() => ({}))) as { historyId?: string; expiration?: string; error?: { message?: string } };
  if (!res.ok) throw new GoogleError(j.error?.message ?? res.statusText, res.status);
  return { historyId: j.historyId ?? null, expiresAt: j.expiration ? new Date(Number(j.expiration)).toISOString() : null };
}

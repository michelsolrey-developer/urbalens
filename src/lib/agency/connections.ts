import "server-only";
/**
 * Conexiones de correo de la agencia (hoy Google; Microsoft queda pendiente) y los trabajos que leen la bandeja:
 * - gmail.sync: busca los correos nuevos y encola uno por correo.
 * - mail.process: lee el correo y, si es un interesado (portal o directo), crea el contacto, la oportunidad y la nota.
 * El token de Google se guarda cifrado y el cuerpo del correo nunca se guarda.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { open, seal } from "@/lib/crypto/secret-box";
import * as gmail from "@/lib/google/gmail";
import { GoogleError } from "@/lib/google/gmail";
import { classify, extractLead, parseGmail, type Mail } from "@/lib/mail/parse-core";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { addActivity, leadFromApi } from "./crm";
import { AGENCY_COLS, type Agency, type Membership } from "./service";
import { askClaude } from "@/lib/ai/claude";
import { queueLeadForAgent } from "./agents";
import { z } from "zod";

export type Connection = { id: string; provider: "google" | "microsoft"; account_email: string; status: "activa" | "revocada" | "error"; last_error: string | null; last_synced_at: string | null; created_at: string };
const PUBLIC_COLS = "id, provider, account_email, status, last_error, last_synced_at, created_at";
const db = () => createAdminClient();

export async function listConnections(agencyId: string): Promise<Connection[]> {
  const { data } = await db().from("agency_connections").select(PUBLIC_COLS).eq("agency_id", agencyId).order("created_at");
  return (data ?? []) as Connection[];
}

export async function saveGoogleConnection(agencyId: string, userId: string, email: string, refreshToken: string, scopes: string[]) {
  const row = { agency_id: agencyId, provider: "google", account_email: email.toLowerCase(), secret_enc: seal(refreshToken, env.connectionsKey()), scopes, status: "activa", last_error: null, sync_cursor: null, created_by: userId, updated_at: new Date().toISOString() };
  const { data, error } = await db().from("agency_connections").upsert(row, { onConflict: "agency_id,provider,account_email" }).select("id").single();
  if (error) throw new Error(error.message);
  await enqueue("gmail.sync", { connectionId: data.id }, { agencyId, dedupeKey: `gsync:${data.id}:inicio:${Date.now()}` });
  return data.id as string;
}

/** Desconectar: se revoca el permiso en Google y se borra la conexión (y con ella el token cifrado). */
export async function disconnect(m: Membership, id: string) {
  const { data } = await db().from("agency_connections").select("secret_enc").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!data) return;
  try { await gmail.revokeToken(open(data.secret_enc, env.connectionsKey())); } catch { /* ya no era válido */ }
  await db().from("agency_connections").delete().eq("id", id).eq("agency_id", m.agency.id);
}

type Conn = Connection & { agency_id: string; secret_enc: string; sync_cursor: string | null };
async function loadConn(id: string): Promise<Conn | null> {
  const { data } = await db().from("agency_connections").select(`${PUBLIC_COLS}, agency_id, secret_enc, sync_cursor`).eq("id", id).maybeSingle();
  return (data as Conn | null) ?? null;
}

/** Token de acceso; si Google lo ha revocado, la conexión queda en «error» y se deja de intentar. */
async function tokenFor(c: Conn) {
  try {
    return await gmail.accessToken(open(c.secret_enc, env.connectionsKey()));
  } catch (e) {
    if (e instanceof GoogleError && e.revoked) {
      await db().from("agency_connections").update({ status: "error", last_error: "Google ha retirado el permiso: vuelve a conectar el correo." }).eq("id", c.id);
      return null;
    }
    throw e;
  }
}

async function syncGoogle(connectionId: string) {
  const c = await loadConn(connectionId);
  if (!c || c.status !== "activa") return;
  const token = await tokenFor(c);
  if (!token) return;
  let ids: string[], cursor: string;
  const delta = c.sync_cursor ? await gmail.newMessageIds(token, c.sync_cursor) : null;
  if (delta) ({ ids, historyId: cursor } = { ids: delta.ids, historyId: delta.historyId });
  else { ids = await gmail.recentMessageIds(token); cursor = (await gmail.profile(token)).historyId; }
  for (const id of ids) await enqueue("mail.process", { connectionId, messageId: id }, { agencyId: c.agency_id, dedupeKey: `gmail:${connectionId}:${id}` });
  await db().from("agency_connections").update({ sync_cursor: cursor, last_synced_at: new Date().toISOString(), last_error: null }).eq("id", connectionId);
}

const Extracted = z.object({ name: z.string().nullable(), email: z.string().nullable(), phone: z.string().nullable(), message: z.string().nullable(), ref: z.string().nullable() });

/** Si el formato del portal no deja sacar nombre y contacto, se lo pedimos a la IA (rápido y barato). */
async function extractWithAI(mail: Mail) {
  const out = await askClaude({
    effort: "low", maxTokens: 800,
    system: "Extraes los datos de contacto de un correo de un portal inmobiliario o de un interesado. Responde solo con JSON: {\"name\":…,\"email\":…,\"phone\":…,\"message\":…,\"ref\":…}. Usa null si un dato no aparece. No inventes nada. El email del portal o de «no responder» no es el del interesado.",
    prompt: `Asunto: ${mail.subject}\nRemitente: ${mail.from.name ?? ""} <${mail.from.email ?? ""}>\nResponder a: ${mail.replyTo ?? ""}\n\n${mail.text.slice(0, 6000)}`,
  });
  const j = out.match(/\{[\s\S]*\}/)?.[0];
  return j ? Extracted.safeParse(JSON.parse(j)).data ?? null : null;
}

async function processMail(connectionId: string, messageId: string) {
  const c = await loadConn(connectionId);
  if (!c || c.status !== "activa") return;
  const token = await tokenFor(c);
  if (!token) return;
  const mail = parseGmail(await gmail.message(token, messageId));
  const { data: assets } = await db().from("agency_assets").select("id, external_ref, operation").eq("agency_id", c.agency_id).not("external_ref", "is", null).limit(5000);
  const refs = (assets ?? []).map((a) => a.external_ref as string);
  const kind = classify(mail, refs);
  const row = { agency_id: c.agency_id, connection_id: connectionId, provider_id: messageId, thread_id: mail.threadId, from_email: mail.from.email, from_name: mail.from.name, subject: mail.subject.slice(0, 300), received_at: mail.date, kind };
  const { data: ins, error } = await db().from("agency_inbox_messages").insert(row).select("id").single();
  if (error) { if (error.code === "23505") return; throw new Error(error.message); } // ya procesado
  if (kind === "otro") { await db().from("agency_inbox_messages").update({ processed_at: new Date().toISOString() }).eq("id", ins.id); return; }

  let lead = extractLead(mail, refs);
  if (!lead.complete) {
    const ai = await extractWithAI(mail).catch(() => null);
    if (ai) lead = { ...lead, name: lead.name ?? ai.name, email: lead.email ?? ai.email?.toLowerCase() ?? null, phone: lead.phone ?? ai.phone, message: lead.message ?? ai.message, ref: lead.ref ?? ai.ref };
  }
  if (!lead.email && !lead.phone) { await db().from("agency_inbox_messages").update({ processed_at: new Date().toISOString(), portal: lead.portal }).eq("id", ins.id); return; }

  const { data: ag } = await db().from("agencies").select(AGENCY_COLS).eq("id", c.agency_id).single();
  const asset = (assets ?? []).find((a) => a.external_ref === lead.ref);
  const rental = asset ? String(asset.operation).startsWith("alquiler") : /alquil|rent|renta/i.test(`${mail.subject} ${mail.text.slice(0, 2000)}`);
  const source = lead.portal ?? "Correo";
  const res = await leadFromApi(ag as Agency, { name: lead.name || lead.email || lead.phone || "Interesado", email: lead.email, phone: lead.phone, message: null, asset_ref: asset ? lead.ref : null, kind: rental ? "inquilino" : "comprador", source });
  await addActivity({ agency: ag as Agency, userId: null as unknown as string }, {
    contact_id: res.contactId, asset_id: asset?.id ?? null, lead_id: res.leadId, kind: "email", actor: "ia",
    body: `${source === "Correo" ? "Correo" : `Correo de ${source}`}: ${lead.message ? `«${lead.message.slice(0, 500)}»` : mail.subject.slice(0, 200)}`,
  });
  await db().from("agency_inbox_messages").update({ processed_at: new Date().toISOString(), portal: lead.portal, lead_id: res.leadId }).eq("id", ins.id);
  if (!res.duplicate || asset) await queueLeadForAgent(c.agency_id, res.leadId);
}

/** Aviso de Gmail por Pub/Sub: encola la sincronización de la conexión de ese correo. */
export async function onGmailPush(emailAddress: string, historyId: string) {
  const { data } = await db().from("agency_connections").select("id, agency_id").eq("provider", "google").eq("status", "activa").ilike("account_email", emailAddress);
  for (const c of data ?? []) await enqueue("gmail.sync", { connectionId: c.id }, { agencyId: c.agency_id, dedupeKey: `gsync:${c.id}:${historyId}` });
  return data?.length ?? 0;
}

/** Tarea diaria: renueva los avisos de Gmail (caducan a los 7 días) y sincroniza por si se perdió alguno. */
export async function dailyConnections() {
  const topic = env.googlePubsubTopic();
  const { data } = await db().from("agency_connections").select(`${PUBLIC_COLS}, agency_id, secret_enc, sync_cursor`).eq("provider", "google").eq("status", "activa").limit(5000);
  for (const c of (data ?? []) as Conn[]) {
    const day = new Date().toISOString().slice(0, 10);
    await enqueue("gmail.sync", { connectionId: c.id }, { agencyId: c.agency_id, dedupeKey: `gsync:${c.id}:dia:${day}` });
    if (!topic) continue;
    const token = await tokenFor(c).catch(() => null);
    if (!token) continue;
    const w = await gmail.watch(token, topic).catch((e) => { console.error("gmail watch", c.id, e); return null; });
    if (w) await db().from("agency_connections").update({ watch_expires_at: w.expiresAt }).eq("id", c.id);
  }
}

registerJob("gmail.sync", (j) => syncGoogle(String(j.payload.connectionId)));
registerJob("mail.process", (j) => processMail(String(j.payload.connectionId), String(j.payload.messageId)));

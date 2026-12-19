import "server-only";
/**
 * Comunicación triangular (ver docs/arquitectura/comunicacion.md): proveedores, conversaciones con un carril por
 * participante, mensajes y órdenes de trabajo. Las partes nunca hablan entre sí: todo pasa por aquí.
 * Los enlaces de los participantes se guardan solo como hash; el token se enseña una vez, al crearlo o renovarlo.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { assertWritable, type Membership } from "@/lib/agency/service";
import { addActivity } from "@/lib/agency/crm";
import { audit } from "@/lib/agency/audit-log";
import { enqueue } from "@/lib/jobs/queue";
import { recordOutcome } from "@/lib/agency/decision";
import { notifyTeam } from "@/lib/agency/selection";
import { publicUrl } from "@/lib/agency/visits";
import { updateIncident } from "@/lib/agency/rentals";
import {
  caseState, eventText, guessTrade, hashToken, newRef, newToken, normalizePhone, suggestSuppliers, supplierRow, visibleTo,
  type Bucket, type CaseState, type Channel, type MessageStatus, type Role, type SupplierInput, type SupplierLite, type Viewer,
} from "./messaging-core";
export type { SupplierInput };
import { needsOwner, transition, TransitionError, type Actor, type Input, type WOAction, type WOStatus, type WorkOrder } from "./workorder-core";

const db = () => createAdminClient();
const UUID = /^[0-9a-f-]{36}$/i;
const LINK_DAYS = 90;
const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const clean = (s: string | null | undefined, max: number) => s?.trim().slice(0, max) || null;

/* ------------------------------ Proveedores ------------------------------ */

export type Supplier = SupplierLite & {
  company: string | null; phone: string | null; email: string | null; preferred_channel: Channel;
  callout_fee: number | null; notes: string | null; updated_at: string;
};
const S_COLS = "id, name, company, trades, zones, phone, email, preferred_channel, callout_fee, notes, rating, jobs_done, active, updated_at";

export async function listSuppliers(agencyId: string, opts: { activeOnly?: boolean } = {}): Promise<Supplier[]> {
  let q = db().from("agency_suppliers").select(S_COLS).eq("agency_id", agencyId).order("active", { ascending: false }).order("name").limit(1000);
  if (opts.activeOnly) q = q.eq("active", true);
  const { data } = await q;
  return (data ?? []) as Supplier[];
}

export async function saveSupplier(m: Membership, i: SupplierInput, id?: string) {
  assertWritable(m.agency);
  const row = supplierRow(i);
  const at = new Date().toISOString();
  const res = id
    ? await db().from("agency_suppliers").update({ ...row, updated_at: at }).eq("id", id).eq("agency_id", m.agency.id).select("id").maybeSingle()
    : await db().from("agency_suppliers").insert({ ...row, agency_id: m.agency.id, created_by: m.userId }).select("id").single();
  if (res.error) throw new Error(res.error.code === "23505" ? "Ya tienes un proveedor con ese teléfono." : res.error.message);
  if (!res.data) throw new Error("Proveedor no encontrado.");
  return res.data.id as string;
}

export async function setSupplierActive(m: Membership, id: string, active: boolean) {
  assertWritable(m.agency);
  await db().from("agency_suppliers").update({ active, updated_at: new Date().toISOString() }).eq("id", id).eq("agency_id", m.agency.id);
}

/* ------------------------------ Conversaciones y participantes ------------------------------ */

export type Participant = {
  id: string; thread_id: string; role: Role; contact_id: string | null; supplier_id: string | null; display_name: string;
  phone: string | null; email: string | null; channel: Channel; token_expires_at: string; revoked_at: string | null;
  share_contact: boolean; wa_window_until: string | null; last_notified_at: string | null; last_seen_at: string | null;
};
const P_COLS = "id, thread_id, role, contact_id, supplier_id, display_name, phone, email, channel, token_expires_at, revoked_at, share_contact, wa_window_until, last_notified_at, last_seen_at";

export type Message = {
  id: string; thread_id: string; lane_participant_id: string | null; direction: "entrante" | "saliente" | "interno" | "sistema";
  author_kind: "persona" | "ia" | "sistema" | "participante"; author_user_id: string | null; author_participant_id: string | null;
  body: string; attachments: { path: string; name: string; mime: string; size: number }[]; channel: Channel | "panel";
  status: MessageStatus; error: string | null; ai_generated: boolean; sent_at: string | null; created_at: string;
  send_after?: string | null; rule_action?: string | null; ai_reasons?: [string, string][] | null;
};
const M_COLS = "id, thread_id, lane_participant_id, direction, author_kind, author_user_id, author_participant_id, body, attachments, channel, status, error, ai_generated, sent_at, created_at, send_after, rule_action, ai_reasons";

const linkFor = (token: string) => `${publicUrl()}/c/${token}`;
const expiry = () => new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString();

async function threadOf(agencyId: string, threadId: string) {
  if (!UUID.test(threadId)) throw new Error("Conversación no encontrada.");
  const { data } = await db().from("agency_threads").select("id, agency_id, asset_id, incident_id, ref, subject, status").eq("id", threadId).eq("agency_id", agencyId).maybeSingle();
  if (!data) throw new Error("Conversación no encontrada.");
  return data as { id: string; agency_id: string; asset_id: string | null; incident_id: string | null; ref: string; subject: string; status: string };
}

/** Crea una conversación con una referencia única (reintenta si la referencia ya existe en la agencia). */
async function createThread(agencyId: string, i: { subject: string; assetId: string | null; incidentId: string | null }) {
  for (let n = 0; n < 5; n++) {
    const { data, error } = await db().from("agency_threads").insert({ agency_id: agencyId, asset_id: i.assetId, incident_id: i.incidentId, ref: newRef(), subject: i.subject.slice(0, 200) }).select("id").single();
    if (!error) return data.id as string;
    if (error.code !== "23505") throw new Error(error.message);
    // La incidencia ya tenía conversación (carrera entre dos personas): se usa esa.
    if (i.incidentId) {
      const { data: cur } = await db().from("agency_threads").select("id").eq("agency_id", agencyId).eq("incident_id", i.incidentId).maybeSingle();
      if (cur) return cur.id as string;
    }
  }
  throw new Error("No se ha podido crear la conversación. Vuelve a intentarlo.");
}

/** La conversación de una incidencia (la crea la primera vez, con el inquilino dentro si lo hay). */
export async function threadForIncident(m: Membership, incidentId: string) {
  if (!UUID.test(incidentId)) throw new Error("Incidencia no encontrada.");
  const { data: cur } = await db().from("agency_threads").select("id").eq("agency_id", m.agency.id).eq("incident_id", incidentId).maybeSingle();
  if (cur) return { threadId: cur.id as string, created: false };
  const { data: inc } = await db().from("agency_incidents").select("id, asset_id, title").eq("id", incidentId).eq("agency_id", m.agency.id).maybeSingle();
  if (!inc) throw new Error("Incidencia no encontrada.");
  const threadId = await createThread(m.agency.id, { subject: inc.title, assetId: inc.asset_id, incidentId });
  const { data: link } = await db().from("agency_asset_contacts").select("agency_contacts(id, full_name, email, phone)").eq("agency_id", m.agency.id).eq("asset_id", inc.asset_id).eq("role", "inquilino").limit(1).maybeSingle();
  const tenant = one(link?.agency_contacts as never) as { id: string; full_name: string; email: string | null; phone: string | null } | null;
  if (tenant) await upsertParticipant(m.agency.id, threadId, { role: "inquilino", contactId: tenant.id, name: tenant.full_name, phone: tenant.phone, email: tenant.email });
  await addActivity(m, { asset_id: inc.asset_id, kind: "sistema", section: "gestion", body: `Conversación abierta para la incidencia «${inc.title}».` });
  return { threadId, created: true };
}

type ParticipantInput = { role: Role; contactId?: string | null; supplierId?: string | null; name: string; phone?: string | null; email?: string | null; channel?: Channel };

/**
 * Añade a alguien a la conversación (o devuelve quien ya estaba). Solo devuelve el enlace cuando lo crea:
 * para volver a compartirlo hay que renovarlo, porque el token no se guarda.
 */
async function upsertParticipant(agencyId: string, threadId: string, i: ParticipantInput) {
  const key = i.supplierId ? { col: "supplier_id", val: i.supplierId } : i.contactId ? { col: "contact_id", val: i.contactId } : null;
  if (key) {
    const { data: cur } = await db().from("agency_thread_participants").select(P_COLS).eq("agency_id", agencyId).eq("thread_id", threadId).eq("role", i.role).eq(key.col, key.val).maybeSingle();
    if (cur) return { participant: cur as Participant, link: null as string | null };
  }
  const phone = normalizePhone(i.phone ?? null);
  const email = clean(i.email, 200)?.toLowerCase() ?? null;
  const channel: Channel = i.channel ?? (phone ? "whatsapp" : email ? "email" : "enlace");
  const token = newToken();
  const { data, error } = await db().from("agency_thread_participants").insert({
    agency_id: agencyId, thread_id: threadId, role: i.role, contact_id: i.contactId ?? null, supplier_id: i.supplierId ?? null,
    display_name: i.name.trim().slice(0, 160) || "Participante", phone, email,
    channel: channel === "whatsapp" && !phone ? "enlace" : channel === "email" && !email ? "enlace" : channel,
    token_hash: hashToken(token), token_expires_at: expiry(),
  }).select(P_COLS).single();
  if (error) throw new Error(error.message);
  return { participant: data as Participant, link: linkFor(token) };
}

export async function addParticipant(m: Membership, threadId: string, i: ParticipantInput) {
  assertWritable(m.agency);
  await threadOf(m.agency.id, threadId);
  if (i.name.trim().length < 1) throw new Error("Escribe su nombre.");
  return upsertParticipant(m.agency.id, threadId, i);
}

/** Nuevo enlace para un participante: el anterior deja de funcionar en el acto. */
export async function renewLink(m: Membership, participantId: string) {
  assertWritable(m.agency);
  if (!UUID.test(participantId)) throw new Error("Participante no encontrado.");
  const token = newToken();
  const { data } = await db().from("agency_thread_participants").update({ token_hash: hashToken(token), token_expires_at: expiry(), revoked_at: null }).eq("id", participantId).eq("agency_id", m.agency.id).select("id").maybeSingle();
  if (!data) throw new Error("Participante no encontrado.");
  return linkFor(token);
}

export async function revokeParticipant(m: Membership, participantId: string) {
  assertWritable(m.agency);
  await db().from("agency_thread_participants").update({ revoked_at: new Date().toISOString() }).eq("id", participantId).eq("agency_id", m.agency.id);
}

/** Quién es el dueño de un enlace (para los portales públicos). Nunca distingue «no existe» de «caducado» hacia fuera. */
export async function participantByToken(token: string) {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token)) return null;
  const { data } = await db().from("agency_thread_participants").select(`${P_COLS}, agency_id`).eq("token_hash", hashToken(token)).maybeSingle();
  if (!data) return null;
  const p = data as Participant & { agency_id: string };
  const active = !p.revoked_at && Date.parse(p.token_expires_at) > Date.now();
  return { ...p, active };
}

export async function setThreadStatus(m: Membership, threadId: string, status: "abierta" | "cerrada") {
  assertWritable(m.agency);
  await threadOf(m.agency.id, threadId);
  await db().from("agency_threads").update({ status, needs_reply: status === "cerrada" ? false : undefined }).eq("agency_id", m.agency.id).eq("id", threadId);
}

/* ------------------------------ Mensajes ------------------------------ */

const touch = (threadId: string, needsReply?: boolean) =>
  // aislado: el caso ya lo ha comprobado quien llama (threadOf o el participante del enlace)
  db().from("agency_threads").update({ last_message_at: new Date().toISOString(), ...(needsReply === undefined ? {} : { needs_reply: needsReply }) }).eq("id", threadId);

/** Estado inicial de un mensaje que sale hacia un participante: por enlace ya está «enviado»; por correo o WhatsApp, a la cola. */
const outboundStatus = (c: Channel): MessageStatus => (c === "enlace" ? "enviado" : "en_cola");

/**
 * Lo que el Gestor IA dejó programado y ya ha pasado su rato para deshacerlo, sale: por enlace queda enviado
 * (la persona lo ve en su portal) y por WhatsApp o correo pasa a la cola de envío. Sin `threadIds`, recorre
 * todas las agencias: lo llama el reloj de cada minuto (/api/cron/cola). Con `threadIds`, solo esos casos:
 * lo usa el Gestor IA cuando algo de riesgo bajo sale al momento. Las lecturas no escriben nunca.
 */
export async function settle(threadIds?: string[]) {
  if (threadIds && !threadIds.length) return;
  const now = new Date().toISOString();
  // Pasos de órdenes que el Gestor IA dejó programados y ya han pasado su margen para deshacer.
  await (await import("./gestor-orders")).settleOrders(threadIds).catch((e) => console.error("pasos del gestor", e));
  const scope = <Q extends { in: (c: string, v: string[]) => Q }>(q: Q) => (threadIds ? q.in("thread_id", threadIds) : q);
  await Promise.all([
    // aislado: reloj de cada minuto: recorre todas las agencias a propósito; solo cambia el estado de lo ya programado
    scope(db().from("agency_messages").update({ status: "enviado", sent_at: now })).eq("status", "programado").eq("channel", "enlace").lte("send_after", now),
    // aislado: reloj de cada minuto: recorre todas las agencias a propósito; solo cambia el estado de lo ya programado
    scope(db().from("agency_messages").update({ status: "en_cola" })).eq("status", "programado").neq("channel", "enlace").lte("send_after", now),
  ]);
}

/**
 * Mensaje del equipo. Sin carril es una nota interna (solo la ve el equipo). Con carril va a esa persona
 * y solo a ella. `review` lo deja pendiente de aprobación (por ejemplo, un borrador de la IA).
 */
export async function postMessage(m: Membership, threadId: string, i: { lane: string | null; body: string; review?: boolean; ai?: boolean }) {
  assertWritable(m.agency);
  const t = await threadOf(m.agency.id, threadId);
  const body = i.body.trim();
  if (!body) throw new Error("Escribe el mensaje.");
  if (body.length > 4000) throw new Error("El mensaje es demasiado largo (máximo 4.000 caracteres).");
  let lane: Participant | null = null;
  if (i.lane) {
    const { data } = await db().from("agency_thread_participants").select(P_COLS).eq("agency_id", m.agency.id).eq("id", i.lane).eq("thread_id", t.id).maybeSingle();
    if (!data) throw new Error("Esa persona no está en la conversación.");
    lane = data as Participant;
    if (lane.revoked_at) throw new Error(`${lane.display_name} ya no tiene acceso a esta conversación.`);
  }
  const at = new Date().toISOString();
  const status: MessageStatus = !lane ? "enviado" : i.review ? "aprobacion" : outboundStatus(lane.channel);
  const { data, error } = await db().from("agency_messages").insert({
    agency_id: m.agency.id, thread_id: t.id, lane_participant_id: lane?.id ?? null, direction: lane ? "saliente" : "interno",
    author_kind: i.ai ? "ia" : "persona", author_user_id: m.userId, body, channel: lane ? lane.channel : "panel", status,
    ai_generated: !!i.ai, sent_at: status === "enviado" ? at : null,
  }).select("id").single();
  if (error) throw new Error(error.message);
  // Contestar a alguien quita el «pendiente de respuesta»; una nota interna no.
  await touch(t.id, lane && status !== "aprobacion" ? false : undefined);
  return { id: data.id as string, status };
}

/** Aprueba un mensaje que esperaba revisión (con el texto corregido si hace falta) y lo pone en marcha. */
/** Aprueba un borrador (con o sin cambios). Devuelve si lo redactó la IA y si la persona lo cambió. */
export async function approveMessage(m: Membership, messageId: string, body?: string): Promise<{ ai: boolean; changed: boolean }> {
  assertWritable(m.agency);
  const { data } = await db().from("agency_messages").select("id, thread_id, status, channel, author_kind, body").eq("id", messageId).eq("agency_id", m.agency.id).maybeSingle();
  if (!data) throw new Error("Mensaje no encontrado.");
  if (data.status !== "aprobacion" && data.status !== "borrador") throw new Error("Este mensaje ya no está pendiente.");
  const at = new Date().toISOString();
  const status = outboundStatus(data.channel as Channel);
  const patch: Record<string, unknown> = { status, approved_by: m.userId, approved_at: at, sent_at: status === "enviado" ? at : null };
  if (body !== undefined) {
    if (!body.trim() || body.length > 4000) throw new Error("Revisa el texto del mensaje.");
    patch.body = body.trim();
  }
  const { data: ok } = await db().from("agency_messages").update(patch).eq("agency_id", m.agency.id).eq("id", messageId).eq("status", data.status).select("id").maybeSingle();
  if (!ok) throw new Error("Alguien ha cambiado este mensaje. Recarga la página.");
  await touch(data.thread_id, false);
  return { ai: data.author_kind === "ia", changed: body !== undefined && body.trim().replace(/\s+/g, " ") !== String(data.body ?? "").trim().replace(/\s+/g, " ") };
}

/** Descarta un borrador. Devuelve si lo había redactado la IA. */
export async function discardMessage(m: Membership, messageId: string): Promise<{ ai: boolean }> {
  assertWritable(m.agency);
  const { data } = await db().from("agency_messages").select("author_kind").eq("id", messageId).eq("agency_id", m.agency.id).maybeSingle();
  await db().from("agency_messages").delete().eq("id", messageId).eq("agency_id", m.agency.id).in("status", ["aprobacion", "borrador"]);
  return { ai: data?.author_kind === "ia" };
}

/**
 * Deshacer lo que el Gestor IA ha enviado solo, mientras aún no ha salido. Vuelve a borrador por aprobar y cuenta
 * como «corregida» en las reglas (la autonomía se gana y también se pierde).
 */
export async function undoMessage(m: Membership, messageId: string) {
  assertWritable(m.agency);
  const now = new Date().toISOString();
  const { data } = await db().from("agency_messages").update({ status: "aprobacion", send_after: null })
    .eq("id", messageId).eq("agency_id", m.agency.id).eq("status", "programado").gt("send_after", now).select("thread_id, rule_action").maybeSingle();
  if (!data) throw new Error("Ya no se puede deshacer: el mensaje ha salido. Si hace falta, escribe una aclaración.");
  await db().from("agency_threads").update({ needs_reply: true }).eq("agency_id", m.agency.id).eq("id", data.thread_id);
  await db().from("agency_ai_outcomes").delete().eq("agency_id", m.agency.id).eq("ref", messageId);
  if (data.rule_action) await recordOutcome(m.agency.id, "gestor", data.rule_action, "corregida", { ref: messageId, actor: m.userId });
  return { threadId: data.thread_id as string };
}

/**
 * Tomar el control de un caso (el Gestor IA deja de actuar en él) o devolvérselo. Al tomarlo, lo que estaba
 * programado vuelve a borrador para que no salga nada sin que lo veas.
 */
export async function setControl(m: Membership, threadId: string, take: boolean) {
  assertWritable(m.agency);
  const t = await threadOf(m.agency.id, threadId);
  const at = new Date().toISOString();
  await db().from("agency_threads").update(take ? { ai_paused: true, ai_paused_by: m.userId, ai_paused_at: at } : { ai_paused: false, ai_paused_by: null, ai_paused_at: null }).eq("agency_id", m.agency.id).eq("id", t.id);
  if (take) await db().from("agency_messages").update({ status: "aprobacion", send_after: null }).eq("agency_id", m.agency.id).eq("thread_id", t.id).eq("status", "programado").gt("send_after", at);
}

/** Aviso automático en el carril de alguien (o para el equipo, sin carril). */
async function systemMessage(agencyId: string, threadId: string, lane: Participant | null, body: string) {
  const at = new Date().toISOString();
  const status: MessageStatus = lane ? outboundStatus(lane.channel) : "enviado";
  await db().from("agency_messages").insert({
    agency_id: agencyId, thread_id: threadId, lane_participant_id: lane?.id ?? null, direction: "sistema", author_kind: "sistema",
    body: body.slice(0, 4000), channel: lane ? lane.channel : "panel", status, sent_at: status === "enviado" ? at : null,
  });
}

/**
 * Mensaje que llega de un participante (desde su portal, y en la fase 3 por correo o WhatsApp).
 * Marca la conversación como pendiente de respuesta y avisa al equipo.
 */
export async function inboundMessage(p: { id: string; agency_id: string; thread_id: string; display_name: string }, i: { body: string; channel: Channel; providerId?: string | null; attachments?: Message["attachments"] }) {
  const body = i.body.trim().slice(0, 4000);
  if (!body && !i.attachments?.length) throw new Error("Escribe el mensaje.");
  const at = new Date().toISOString();
  const { error } = await db().from("agency_messages").insert({
    agency_id: p.agency_id, thread_id: p.thread_id, lane_participant_id: p.id, direction: "entrante", author_kind: "participante",
    author_participant_id: p.id, body: body || "(adjunto)", attachments: i.attachments ?? [], channel: i.channel, status: "recibido",
    provider_message_id: i.providerId ?? null, sent_at: at,
  });
  // El mismo mensaje del proveedor de canal dos veces (reintento del webhook) no se duplica.
  if (error?.code === "23505") return { duplicate: true };
  if (error) throw new Error(error.message);
  const patch: Record<string, unknown> = { last_seen_at: at };
  if (i.channel === "whatsapp") patch.wa_window_until = new Date(Date.now() + 24 * 3_600_000).toISOString();
  await db().from("agency_thread_participants").update(patch).eq("agency_id", p.agency_id).eq("id", p.id);
  await db().from("agency_threads").update({ last_message_at: at, needs_reply: true, status: "abierta" }).eq("agency_id", p.agency_id).eq("id", p.thread_id);
  const { data: t } = await db().from("agency_threads").select("asset_id, subject").eq("agency_id", p.agency_id).eq("id", p.thread_id).maybeSingle();
  // El Gestor IA prepara la respuesta en segundo plano (patrones y plantillas primero; Claude solo si hace falta).
  await enqueue("gestor.turn", { threadId: p.thread_id }, { agencyId: p.agency_id, dedupeKey: `gestor:${p.thread_id}:${at}`, maxAttempts: 2 }).catch((e) => console.error("gestor", e));
  await notifyTeam(p.agency_id, t?.asset_id ?? null, `msg-${p.thread_id}-${at.slice(0, 15)}`, `Mensaje de ${p.display_name}`, `${t?.subject ?? "Conversación"}: ${body.slice(0, 200)}`, `/panel/bandeja/${p.thread_id}`);
  return { duplicate: false };
}

/* ------------------------------ Bandeja ------------------------------ */

export type InboxRow = {
  id: string; ref: string; subject: string; status: string; needsReply: boolean; lastAt: string; assetId: string | null; incidentId: string | null;
  address: string | null; people: { name: string; role: Role }[];
  last: { body: string; direction: string; who: string | null } | null; pendingApproval: number; failed: number; stepPending: number; order: { status: WOStatus } | null;
};

/** Conversaciones de la agencia: primero las que esperan respuesta o aprobación. */
export async function inbox(agencyId: string, filter: "pendientes" | "abiertas" | "cerradas" = "pendientes"): Promise<InboxRow[]> {
  // Una sola consulta con índice: el resumen de cada caso (último mensaje, pendientes, orden) lo mantienen
  // triggers de la base de datos al escribir (thread_summary_*), no se calcula al leer.
  let q = db().from("agency_threads").select("id, ref, subject, status, needs_reply, last_message_at, asset_id, incident_id, last_body, last_direction, last_author_participant_id, pending_approval, failed_count, order_status, step_pending, agency_assets(address, title)").eq("agency_id", agencyId).order("last_message_at", { ascending: false }).limit(200);
  q = filter === "cerradas" ? q.eq("status", "cerrada") : q.eq("status", "abierta");
  const { data: ts } = await q;
  const threads = ts ?? [];
  if (!threads.length) return [];
  const ids = threads.map((t) => t.id);
  const { data: parts } = await db().from("agency_thread_participants").select("id, thread_id, display_name, role, revoked_at").eq("agency_id", agencyId).in("thread_id", ids).limit(2000);
  const names = new Map((parts ?? []).map((p) => [p.id, p.display_name as string]));
  const rows = threads.map((t) => {
    const asset = one(t.agency_assets as { address: string | null; title: string | null } | { address: string | null; title: string | null }[] | null);
    const lastWho = t.last_author_participant_id as string | null;
    return {
      id: t.id, ref: t.ref, subject: t.subject, status: t.status, needsReply: t.needs_reply, lastAt: t.last_message_at, assetId: t.asset_id, incidentId: t.incident_id,
      address: asset?.address ?? asset?.title ?? null,
      people: (parts ?? []).filter((x) => x.thread_id === t.id && !x.revoked_at).map((x) => ({ name: x.display_name as string, role: x.role as Role })),
      last: t.last_body != null ? { body: t.last_body as string, direction: t.last_direction as string, who: lastWho ? names.get(lastWho) ?? null : null } : null,
      pendingApproval: Number(t.pending_approval ?? 0), failed: Number(t.failed_count ?? 0), stepPending: Number(t.step_pending ?? 0),
      order: t.order_status ? { status: t.order_status as WOStatus } : null,
    };
  });
  if (filter !== "pendientes") return rows;
  return rows.filter((r) => r.needsReply || r.pendingApproval || r.stepPending || r.failed || (r.order && ["presupuestada", "hecha"].includes(r.order.status)));
}

export type BoardRow = InboxRow & { state: CaseState };
/** La bandeja entera: casos abiertos con su grupo y etiqueta (calculados con código, sin IA) y cuántos hay cerrados. */
export async function caseBoard(agencyId: string) {
  const [open, { count: closed }] = await Promise.all([
    inbox(agencyId, "abiertas"),
    db().from("agency_threads").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("status", "cerrada"),
  ]);
  const rows: BoardRow[] = open.map((r) => ({ ...r, state: caseState(r) }));
  const n = (b: Bucket) => rows.filter((r) => r.state.bucket === b).length;
  return { rows, counts: { todos: rows.length, te_necesita: n("te_necesita"), esperando: n("esperando"), en_marcha: n("en_marcha"), cerrados: closed ?? 0 } };
}

/** Cuántos casos necesitan a una persona (contador del menú). Sin casos abiertos, una sola consulta. */
export async function inboxCount(agencyId: string) {
  const { count } = await db().from("agency_threads").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("status", "abierta");
  if (!count) return 0;
  return (await caseBoard(agencyId)).counts.te_necesita;
}

/* ------------------------------ Vista de una conversación ------------------------------ */

export type OrderRow = WorkOrder & {
  id: string; incident_id: string; asset_id: string; supplier_id: string; thread_id: string; description: string; access_notes: string | null;
  quote_note: string | null; quote_at: string | null; final_amount: number | null; done_at: string | null; done_note: string | null;
  photos: { path: string; name: string }[]; verified_at: string | null; verified_via: string | null; rating: number | null; created_at: string; updated_at: string;
  ai_pending?: import("./gestor-orders-core").Pending | null;
};
const O_COLS = "id, incident_id, asset_id, supplier_id, thread_id, ai_pending, status, description, access_notes, needs_quote, quote_amount, quote_note, quote_at, approved_override, final_amount, slots, scheduled_start, scheduled_end, done_at, done_note, photos, verified_at, verified_via, rating, history, created_at, updated_at";

/** Todo lo de una conversación para el equipo: participantes (sin hash), mensajes por carril y órdenes. */
export async function threadView(m: Membership, threadId: string) {
  if (!UUID.test(threadId)) return null;
  const { data: t } = await db().from("agency_threads").select("id, ref, subject, status, needs_reply, asset_id, incident_id, created_at, ai_paused, ai_paused_at, agency_assets(title, address)").eq("id", threadId).eq("agency_id", m.agency.id).maybeSingle();
  if (!t) return null;
  const [{ data: ps }, { data: ms }, { data: os }, { data: inc }, { data: ag }] = await Promise.all([
    db().from("agency_thread_participants").select(P_COLS).eq("agency_id", m.agency.id).eq("thread_id", threadId).order("created_at"),
    db().from("agency_messages").select(M_COLS).eq("agency_id", m.agency.id).eq("thread_id", threadId).order("created_at").limit(1000),
    db().from("agency_work_orders").select(`${O_COLS}, agency_suppliers(name, phone, email)`).eq("agency_id", m.agency.id).eq("thread_id", threadId).order("created_at", { ascending: false }),
    t.incident_id ? db().from("agency_incidents").select("id, title, description, urgency, status, cost_estimate, owner_decision, contract_id").eq("agency_id", m.agency.id).eq("id", t.incident_id).maybeSingle() : Promise.resolve({ data: null }),
    db().from("agencies").select("incident_threshold").eq("id", m.agency.id).maybeSingle(),
  ]);
  const viewer: Viewer = { kind: "equipo" };
  const asset = one(t.agency_assets as never) as { title: string | null; address: string | null } | null;
  return {
    thread: { id: t.id as string, ref: t.ref as string, subject: t.subject as string, status: t.status as string, needsReply: t.needs_reply as boolean, assetId: t.asset_id as string | null, where: asset?.title || asset?.address || null, aiPaused: !!t.ai_paused, aiPausedAt: (t.ai_paused_at as string | null) ?? null },
    participants: (ps ?? []) as Participant[],
    messages: ((ms ?? []) as Message[]).filter((x) => visibleTo(x, viewer)),
    orders: (os ?? []).map((o) => ({ ...(o as unknown as OrderRow), supplier: one(o.agency_suppliers as never) as { name: string; phone: string | null; email: string | null } | null })),
    incident: inc as { id: string; title: string; description: string | null; urgency: string; status: string; cost_estimate: number | null; owner_decision: { approved: boolean } | null; contract_id: string | null } | null,
    threshold: Number(ag?.incident_threshold ?? 300),
  };
}

/** Lo que ve un participante en su portal: solo su carril y lo que le toca de la orden. */
export async function participantView(p: { id: string; thread_id: string; agency_id: string; role: Role; supplier_id: string | null }) {
  const [{ data: t }, { data: ms }, { data: os }] = await Promise.all([
    db().from("agency_threads").select("ref, subject, status, agency_assets(title, address), agencies(name, brand_color, logo_url, contact_phone, contact_email)").eq("agency_id", p.agency_id).eq("id", p.thread_id).maybeSingle(),
    db().from("agency_messages").select(M_COLS).eq("agency_id", p.agency_id).eq("thread_id", p.thread_id).eq("lane_participant_id", p.id).order("created_at").limit(500),
    db().from("agency_work_orders").select(O_COLS).eq("agency_id", p.agency_id).eq("thread_id", p.thread_id).not("status", "in", "(borrador,cancelada)").order("created_at", { ascending: false }),
  ]);
  const viewer: Viewer = { kind: "participante", id: p.id };
  // El proveedor solo ve sus órdenes; el cliente, las de su incidencia.
  const orders = ((os ?? []) as unknown as OrderRow[]).filter((o) => p.role !== "proveedor" || o.supplier_id === p.supplier_id);
  await db().from("agency_thread_participants").update({ last_seen_at: new Date().toISOString() }).eq("agency_id", p.agency_id).eq("id", p.id);
  return { thread: t, messages: ((ms ?? []) as Message[]).filter((x) => visibleTo(x, viewer)), orders };
}

/* ------------------------------ Órdenes de trabajo ------------------------------ */

/** Proveedores que mejor encajan con una incidencia (oficio adivinado del texto y zona del inmueble). */
export async function suggestForIncident(agencyId: string, incidentId: string) {
  const { data: inc } = await db().from("agency_incidents").select("title, description, agency_assets(address)").eq("id", incidentId).eq("agency_id", agencyId).maybeSingle();
  if (!inc) return { trade: "otros" as const, suggestions: [] };
  const trade = guessTrade(`${inc.title} ${inc.description ?? ""}`);
  const zone = (one(inc.agency_assets as never) as { address: string | null } | null)?.address ?? null;
  return { trade, suggestions: suggestSuppliers(await listSuppliers(agencyId, { activeOnly: true }), { trade, zone }) };
}

export type OrderInput = { supplierId: string; description: string; accessNotes?: string | null; needsQuote: boolean; send: boolean };

/**
 * Encarga una incidencia a un proveedor: conversación (si no existía), proveedor dentro con su carril y la orden.
 * Con `send` sale ya hacia el proveedor. Devuelve su enlace si es la primera vez que entra.
 */
export async function createWorkOrder(m: Membership, incidentId: string, i: OrderInput) {
  assertWritable(m.agency);
  if (!UUID.test(i.supplierId)) throw new Error("Elige un proveedor.");
  const description = i.description.trim();
  if (description.length < 3) throw new Error("Describe el trabajo.");
  const { data: inc } = await db().from("agency_incidents").select("id, asset_id, title, status").eq("id", incidentId).eq("agency_id", m.agency.id).maybeSingle();
  if (!inc) throw new Error("Incidencia no encontrada.");
  if (inc.status === "resuelta") throw new Error("Esta incidencia ya está resuelta.");
  const { data: s } = await db().from("agency_suppliers").select(S_COLS).eq("id", i.supplierId).eq("agency_id", m.agency.id).maybeSingle();
  if (!s || !s.active) throw new Error("Ese proveedor no está disponible.");
  const { data: open } = await db().from("agency_work_orders").select("id").eq("agency_id", m.agency.id).eq("incident_id", incidentId).not("status", "in", "(rechazada,verificada,cancelada)").limit(1).maybeSingle();
  if (open) throw new Error("Esta incidencia ya tiene un trabajo en marcha. Cancélalo antes de encargar otro.");
  const { threadId } = await threadForIncident(m, incidentId);
  const { participant, link } = await upsertParticipant(m.agency.id, threadId, { role: "proveedor", supplierId: s.id, name: s.company ? `${s.name} (${s.company})` : s.name, phone: s.phone, email: s.email, channel: s.preferred_channel as Channel });
  if (participant.revoked_at) await db().from("agency_thread_participants").update({ revoked_at: null }).eq("agency_id", m.agency.id).eq("id", participant.id);
  const { data: o, error } = await db().from("agency_work_orders").insert({
    agency_id: m.agency.id, incident_id: incidentId, asset_id: inc.asset_id, supplier_id: s.id, thread_id: threadId,
    description: description.slice(0, 2000), access_notes: clean(i.accessNotes, 600), needs_quote: i.needsQuote, created_by: m.userId,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await db().from("agency_incidents").update({ supplier: s.name.slice(0, 160), updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", incidentId);
  await addActivity(m, { asset_id: inc.asset_id, kind: "sistema", section: "gestion", body: `Trabajo encargado a ${s.name}: ${inc.title}.` });
  if (i.send) await advanceOrder({ kind: "equipo", m }, o.id, "enviar", {});
  return { orderId: o.id as string, threadId, supplierLink: link };
}

/** Quién mueve la orden: el equipo, una parte desde su enlace o el Gestor IA (según las reglas de la agencia). */
export type Who = { kind: "equipo"; m: Membership } | { kind: "participante"; p: { id: string; agency_id: string; role: Role; supplier_id: string | null; display_name: string } } | { kind: "ia"; agencyId: string };

/**
 * Único punto por el que cambia una orden de trabajo. Comprueba quién puede hacer qué (núcleo puro), guarda
 * con control de concurrencia, mantiene la incidencia al día y deja un aviso en el carril de cada parte.
 */
export async function advanceOrder(who: Who, orderId: string, action: WOAction, input: Input) {
  if (!UUID.test(orderId)) throw new Error("Orden no encontrada.");
  const agencyId = who.kind === "equipo" ? who.m.agency.id : who.kind === "ia" ? who.agencyId : who.p.agency_id;
  if (who.kind === "equipo") assertWritable(who.m.agency);
  const { data: row } = await db().from("agency_work_orders").select(`${O_COLS}, agency_suppliers(name)`).eq("id", orderId).eq("agency_id", agencyId).maybeSingle();
  if (!row) throw new Error("Orden no encontrada.");
  const o = row as unknown as OrderRow & { agency_suppliers: unknown };
  const supplierName = (one(o.agency_suppliers as never) as { name: string } | null)?.name ?? "el proveedor";

  let by: Actor = "gestor";
  if (who.kind === "participante") {
    if (who.p.role === "proveedor") {
      if (who.p.supplier_id !== o.supplier_id) throw new Error("Esta orden no es tuya.");
      by = "proveedor";
    } else if (who.p.role === "inquilino" || who.p.role === "residente" || who.p.role === "propietario") by = "cliente";
    else throw new Error("No puedes hacer este paso.");
    const { data: same } = await db().from("agency_thread_participants").select("thread_id").eq("agency_id", agencyId).eq("id", who.p.id).maybeSingle();
    if (same?.thread_id !== o.thread_id) throw new Error("Esta orden no es de tu conversación.");
  }

  const [{ data: inc }, { data: ag }] = await Promise.all([
    db().from("agency_incidents").select("id, asset_id, contract_id, title, status, cost_estimate, owner_decision").eq("agency_id", agencyId).eq("id", o.incident_id).maybeSingle(),
    db().from("agencies").select("incident_threshold").eq("id", agencyId).maybeSingle(),
  ]);
  const threshold = Number(ag?.incident_threshold ?? 300);
  // El propietario aprobó en su portal un importe igual o mayor que el presupuesto actual.
  const decision = inc?.owner_decision as { approved?: boolean } | null;
  const ownerApproved = !!decision?.approved && inc?.status === "aprobada" && o.quote_amount != null && Number(inc.cost_estimate ?? -1) >= Number(o.quote_amount);

  let next;
  try {
    next = transition(o, action, by, input, { threshold, ownerApproved });
  } catch (e) {
    if (e instanceof TransitionError) throw new Error(e.message);
    throw e;
  }
  const at = new Date().toISOString();
  const { extra, ...patch } = next;
  const { data: saved } = await db().from("agency_work_orders").update({ ...patch, ...extra, updated_at: at, ai_pending: null }).eq("agency_id", agencyId).eq("id", orderId).eq("status", o.status).eq("updated_at", o.updated_at).select("id").maybeSingle();
  if (!saved) throw new Error("Alguien acaba de cambiar esta orden. Recarga la página y vuelve a intentarlo.");

  const after = { ...o, ...patch, ...extra } as OrderRow;
  await syncIncident(agencyId, inc, after, action);
  await laneNotices(agencyId, o.thread_id, o.supplier_id, action, after, by);

  const label = `${ACTION_TEXT[action]} · ${supplierName}${after.quote_amount != null && (action === "presupuestar" || action === "aprobar") ? ` · ${Number(after.quote_amount).toLocaleString("es-ES")} €` : ""}`;
  if (who.kind === "participante") {
    await audit({ agencyId, actor: "sistema", action: by === "proveedor" ? "proveedor.orden" : "cliente.orden", label, entity: "orden", entityId: orderId, via: "sistema" });
    const href = `/panel/bandeja/${o.thread_id}`;
    await notifyTeam(agencyId, o.asset_id, `wo-${orderId}-${action}-${at.slice(0, 16)}`, `${by === "proveedor" ? supplierName : "El cliente"}: ${ACTION_TEXT[action].toLowerCase()}`, `${inc?.title ?? "Incidencia"} · ${label}`, href);
  } else if (who.kind === "ia") {
    await audit({ agencyId, actor: "ia", action: "ia.gestor", label: `Gestor IA · ${label}`, entity: "orden", entityId: orderId, via: "sistema" });
    await notifyTeam(agencyId, o.asset_id, `wo-${orderId}-${action}-${at.slice(0, 16)}`, `Gestor IA: ${ACTION_TEXT[action].toLowerCase()}`, `${inc?.title ?? "Incidencia"} · ${label}`, `/panel/bandeja/${o.thread_id}`);
  } else if (inc) {
    await addActivity(who.m, { asset_id: inc.asset_id, kind: "sistema", section: "gestion", body: `Trabajo «${inc.title}»: ${label}.` });
  }
  return { status: after.status, ownerNeeded: action === "presupuestar" && needsOwner(after.quote_amount, threshold) && !ownerApproved };
}

const ACTION_TEXT: Record<WOAction, string> = {
  enviar: "Orden enviada", aceptar: "Trabajo aceptado", rechazar: "Trabajo rechazado", presupuestar: "Presupuesto enviado", aprobar: "Presupuesto aprobado",
  proponer_franjas: "Franjas propuestas", programar: "Cita fijada", hecha: "Trabajo hecho", verificar: "Trabajo verificado", no_resuelto: "No está resuelto", cancelar: "Orden cancelada",
};

type IncRow = { id: string; asset_id: string; contract_id: string | null; title: string; status: string; cost_estimate: number | null } | null;

/** La incidencia refleja lo que pasa en la orden: proveedor, presupuesto, en curso, coste final y resuelta. */
async function syncIncident(agencyId: string, inc: IncRow, o: OrderRow, action: WOAction) {
  if (!inc) return;
  const at = new Date().toISOString();
  const patch: Record<string, unknown> = { updated_at: at };
  switch (action) {
    case "enviar": if (inc.status === "abierta") patch.status = "en_curso"; break;
    case "presupuestar": patch.cost_estimate = o.quote_amount; break;
    case "aprobar": if (["abierta", "aprobada", "aprobacion", "rechazada"].includes(inc.status)) patch.status = "en_curso"; break;
    case "hecha": patch.cost_final = o.final_amount ?? o.quote_amount; break;
    case "verificar": {
      patch.status = "resuelta"; patch.resolved_at = at;
      const { data: s } = await db().from("agency_suppliers").select("rating, jobs_done").eq("agency_id", agencyId).eq("id", o.supplier_id).maybeSingle();
      if (s) {
        const jobs = (s.jobs_done ?? 0) + 1;
        const rating = o.rating ? Math.round((((Number(s.rating ?? o.rating) * (jobs - 1)) + o.rating) / jobs) * 10) / 10 : s.rating;
        await db().from("agency_suppliers").update({ jobs_done: jobs, rating, updated_at: at }).eq("agency_id", agencyId).eq("id", o.supplier_id);
      }
      break;
    }
    case "rechazar": case "cancelar": patch.supplier = null; if (inc.status !== "resuelta") patch.status = "abierta"; break;
    default: break;
  }
  if (Object.keys(patch).length > 1) await db().from("agency_incidents").update(patch).eq("id", inc.id).eq("agency_id", agencyId);
}

/** Cada parte recibe solo el aviso que le toca, en su carril. El equipo ve todos. */
async function laneNotices(agencyId: string, threadId: string, supplierId: string, action: WOAction, o: OrderRow, by: Actor) {
  const { data: ps } = await db().from("agency_thread_participants").select(P_COLS).eq("agency_id", agencyId).eq("thread_id", threadId).is("revoked_at", null);
  const all = (ps ?? []) as Participant[];
  const supplier = all.find((p) => p.role === "proveedor" && p.supplier_id === supplierId) ?? null;
  const clients = all.filter((p) => p.role === "inquilino" || p.role === "residente");
  const amount = o.quote_amount != null ? Number(o.quote_amount) : null;
  const to = async (p: Participant | null, text: string) => { if (p) await systemMessage(agencyId, threadId, p, text); };
  switch (action) {
    case "enviar": await to(supplier, eventText("enviada", {}, "proveedor")); break;
    case "presupuestar": await systemMessage(agencyId, threadId, null, eventText("presupuesto", { amount }, "equipo")); break;
    case "aprobar": await to(supplier, eventText("aprobado", { amount }, "proveedor")); break;
    case "proponer_franjas":
      for (const c of clients) await to(c, `El técnico propone ${o.slots.length === 1 ? "una franja" : `${o.slots.length} franjas`} para la visita. Elige la que te venga bien.`);
      break;
    case "programar":
      // Quien fija la cita no necesita que se la avisen; el cliente recibe siempre la confirmación.
      if (by !== "proveedor") await to(supplier, eventText("cita", { when: o.scheduled_start }, "proveedor"));
      for (const c of clients) await to(c, eventText("cita", { when: o.scheduled_start }, "cliente"));
      break;
    case "hecha": for (const c of clients) await to(c, eventText("hecha", {}, "cliente")); break;
    case "verificar": await to(supplier, eventText("verificada", {}, "proveedor")); for (const c of clients) if (by !== "cliente") await to(c, eventText("verificada", {}, "cliente")); break;
    case "no_resuelto": await to(supplier, "El cliente indica que el problema sigue. Propón nuevas franjas para volver."); break;
    case "cancelar": await to(supplier, eventText("cancelada", {}, "proveedor")); break;
    default: break;
  }
  await touch(threadId);
}

/**
 * Un presupuesto por encima del umbral pasa al propietario con el flujo que ya existe (portal y correo):
 * la incidencia queda «Esperando al propietario» con el importe del proveedor.
 */
export async function askOwnerForQuote(m: Membership, orderId: string) {
  assertWritable(m.agency);
  const { data: o } = await db().from("agency_work_orders").select("id, incident_id, status, quote_amount").eq("id", orderId).eq("agency_id", m.agency.id).maybeSingle();
  if (!o) throw new Error("Orden no encontrada.");
  if (o.status !== "presupuestada" || o.quote_amount == null) throw new Error("Solo se pide al propietario un presupuesto recibido.");
  await db().from("agency_incidents").update({ status: "abierta" }).eq("agency_id", m.agency.id).eq("id", o.incident_id).in("status", ["aprobada", "rechazada", "en_curso"]);
  return updateIncident(m, o.incident_id, { estimate: Number(o.quote_amount), status: "en_curso" });
}

/** Trabajos de un proveedor (para su ficha en el panel). */
export async function ordersForSupplier(agencyId: string, supplierId: string) {
  const { data } = await db().from("agency_work_orders").select("id, status, description, quote_amount, final_amount, scheduled_start, rating, thread_id, updated_at").eq("agency_id", agencyId).eq("supplier_id", supplierId).order("updated_at", { ascending: false }).limit(50);
  return data ?? [];
}

import "server-only";
import { audit } from "./audit-log";
import { AGENT_NAME } from "./audit-core";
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
import { classify, extractLead, parseGmail, portalOf, type Mail } from "@/lib/mail/parse-core";
import { buildRaw, replySubject } from "@/lib/mail/compose-core";
import { GMAIL_SEND } from "@/lib/google/oauth-core";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { addActivity, leadFromApi } from "./crm";
import { AGENCY_COLS, type Agency, type Membership } from "./service";
import { askClaude, askClaudeWith } from "@/lib/ai/claude";
import { DOC_EXTRACT_SYSTEM, DocExtractSchema, gmailDailyLimit } from "./agents-core";
import { queueLeadForAgent } from "./agents";
import { z } from "zod";

export type Connection = { id: string; provider: "google" | "microsoft"; account_email: string; status: "activa" | "revocada" | "error"; last_error: string | null; last_synced_at: string | null; created_at: string; scopes: string[] };
const PUBLIC_COLS = "id, provider, account_email, status, last_error, last_synced_at, created_at, scopes";
export const canSend = (c: Pick<Connection, "status" | "scopes">) => c.status === "activa" && (c.scopes ?? []).includes(GMAIL_SEND);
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
      await db().from("agency_connections").update({ status: "error", last_error: "Google ha retirado el permiso: vuelve a conectar el correo." }).eq("agency_id", c.agency_id).eq("id", c.id);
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
  await db().from("agency_connections").update({ sync_cursor: cursor, last_synced_at: new Date().toISOString(), last_error: null }).eq("agency_id", c.agency_id).eq("id", connectionId);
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

/** ¿Escribe alguien que ya es interesado (oportunidad abierta)? Entonces es una respuesta: no se crea otra. */
async function openLeadOf(agencyId: string, email: string | null) {
  if (!email) return null;
  const { data: cs } = await db().from("agency_contacts").select("id").eq("agency_id", agencyId).ilike("email", email).limit(5);
  if (!cs?.length) return null;
  const { data: l } = await db().from("agency_leads").select("id, contact_id, asset_id").eq("agency_id", agencyId).in("contact_id", cs.map((c) => c.id)).not("status", "in", "(ganado,perdido)").order("updated_at", { ascending: false }).limit(1).maybeSingle();
  return l as { id: string; contact_id: string; asset_id: string | null } | null;
}

const READABLE = /^(application\/pdf|image\/(jpeg|png|gif|webp))$/;

async function processMail(connectionId: string, messageId: string) {
  const c = await loadConn(connectionId);
  if (!c || c.status !== "activa") return;
  const token = await tokenFor(c);
  if (!token) return;
  const mail = parseGmail(await gmail.message(token, messageId));
  const { data: assets } = await db().from("agency_assets").select("id, external_ref, operation").eq("agency_id", c.agency_id).not("external_ref", "is", null).limit(5000);
  const refs = (assets ?? []).map((a) => a.external_ref as string);
  const sender = mail.replyTo && !portalOf(mail.replyTo) ? mail.replyTo : mail.from.email;
  const existing = portalOf(mail.from.email) ? null : await openLeadOf(c.agency_id, sender);
  const kind = existing ? "interesado" : classify(mail, refs);
  const row = { agency_id: c.agency_id, connection_id: connectionId, provider_id: messageId, thread_id: mail.threadId, rfc_message_id: mail.messageId, from_email: mail.from.email, from_name: mail.from.name, subject: mail.subject.slice(0, 300), received_at: mail.date, kind };
  const { data: ins, error } = await db().from("agency_inbox_messages").insert(row).select("id").eq("agency_id", c.agency_id).single();
  if (error) { if (error.code === "23505") return; throw new Error(error.message); } // ya procesado
  const finish = (patch: Record<string, unknown> = {}) => db().from("agency_inbox_messages").update({ processed_at: new Date().toISOString(), ...patch }).eq("agency_id", c.agency_id).eq("id", ins.id);
  // Respuesta del inquilino de un alquiler con impago: va a su historial (y a la promesa, si la hay), no a oportunidades.
  if (!existing && sender && !portalOf(mail.from.email)) {
    const { arrearsReply } = await import("./arrears");
    if (await arrearsReply(c.agency_id, sender, { subject: mail.subject, text: mail.text }).catch((e) => { console.error("impago respuesta", e); return false; })) { await finish(); return; }
  }
  if (kind === "otro") { await finish(); return; }
  const { data: ag } = await db().from("agencies").select(AGENCY_COLS).eq("id", c.agency_id).single();
  const sys = { agency: ag as Agency, userId: null as unknown as string };
  const docs = mail.attachments.filter((x) => READABLE.test(x.mime));

  // Respuesta de un interesado que ya conocemos (p. ej. con sus nóminas): se añade a su oportunidad.
  if (existing) {
    await addActivity(sys, { contact_id: existing.contact_id, asset_id: existing.asset_id, lead_id: existing.id, kind: "email", actor: "ia", body: `Correo del interesado: ${mail.subject.slice(0, 200)}${docs.length ? ` · ${docs.length} adjunto${docs.length === 1 ? "" : "s"}` : ""}` });
    await finish({ lead_id: existing.id });
    if (docs.length) await enqueue("mail.documents", { connectionId, messageId, leadId: existing.id, inboxId: ins.id }, { agencyId: c.agency_id, dedupeKey: `docs:${connectionId}:${messageId}` });
    else await queueLeadForAgent(c.agency_id, existing.id, ins.id);
    return;
  }

  let lead = extractLead(mail, refs);
  if (!lead.complete) {
    const ai = await extractWithAI(mail).catch(() => null);
    if (ai) lead = { ...lead, name: lead.name ?? ai.name, email: lead.email ?? ai.email?.toLowerCase() ?? null, phone: lead.phone ?? ai.phone, message: lead.message ?? ai.message, ref: lead.ref ?? ai.ref };
  }
  if (!lead.email && !lead.phone) { await finish({ portal: lead.portal }); return; }

  const asset = (assets ?? []).find((a) => a.external_ref === lead.ref);
  const rental = asset ? String(asset.operation).startsWith("alquiler") : /alquil|rent|renta/i.test(`${mail.subject} ${mail.text.slice(0, 2000)}`);
  const source = lead.portal ?? "Correo";
  const res = await leadFromApi(ag as Agency, { name: lead.name || lead.email || lead.phone || "Interesado", email: lead.email, phone: lead.phone, message: null, asset_ref: asset ? lead.ref : null, kind: rental ? "inquilino" : "comprador", source });
  await addActivity(sys, {
    contact_id: res.contactId, asset_id: asset?.id ?? null, lead_id: res.leadId, kind: "email", actor: "ia",
    body: `${source === "Correo" ? "Correo" : `Correo de ${source}`}: ${lead.message ? `«${lead.message.slice(0, 500)}»` : mail.subject.slice(0, 200)}`,
  });
  await finish({ portal: lead.portal, lead_id: res.leadId });
  if (docs.length && !lead.portal) await enqueue("mail.documents", { connectionId, messageId, leadId: res.leadId, inboxId: ins.id }, { agencyId: c.agency_id, dedupeKey: `docs:${connectionId}:${messageId}` });
  else await queueLeadForAgent(c.agency_id, res.leadId, ins.id);
}

/** Lee los adjuntos de un interesado (nóminas, contratos…), guarda solo los datos de solvencia y vuelve a decidir. */
async function processDocuments(connectionId: string, messageId: string, leadId: string, inboxId: string | null) {
  const c = await loadConn(connectionId);
  if (!c || c.status !== "activa") return;
  const token = await tokenFor(c);
  if (!token) return;
  const mail = parseGmail(await gmail.message(token, messageId));
  for (const a of mail.attachments.filter((x) => READABLE.test(x.mime)).slice(0, 8)) {
    const file = await gmail.attachment(token, messageId, a.id);
    if (file.size > 8_000_000) continue;
    const block = a.mime === "application/pdf"
      ? { type: "document" as const, source: { type: "base64" as const, media_type: "application/pdf" as const, data: file.base64 } }
      : { type: "image" as const, source: { type: "base64" as const, media_type: a.mime as "image/jpeg" | "image/png" | "image/gif" | "image/webp", data: file.base64 } };
    const out = await askClaudeWith({ system: DOC_EXTRACT_SYSTEM, effort: "low", maxTokens: 1000, content: [block, { type: "text", text: `Archivo: ${a.name}` }] }).catch(() => "");
    const j = out.match(/\{[\s\S]*\}/)?.[0];
    const x = j ? (() => { try { return DocExtractSchema.safeParse(JSON.parse(j)).data ?? null; } catch { return null; } })() : null;
    await db().from("agency_lead_documents").insert({ agency_id: c.agency_id, lead_id: leadId, kind: x?.kind ?? "otro", holder: x?.holder ?? null, net_monthly: x?.net_monthly ?? null, period: x?.period ?? null, employer: x?.employer ?? null, contract_type: x?.contract_type ?? null, file_name: a.name.slice(0, 200), provider_message_id: messageId });
  }
  await queueLeadForAgent(c.agency_id, leadId, inboxId, messageId);
}

/**
 * Envía por Gmail la respuesta de una propuesta del agente: en el mismo hilo si el interesado escribió
 * directamente; si vino de un portal, un correo nuevo a su email. Devuelve false si no se puede enviar.
 */
export async function sendReply(agencyId: string, runId: string, text: string, userId: string | null): Promise<boolean | "limite"> {
  const { data: run } = await db().from("agency_agent_runs").select("id, agent_kind, lead_id, contact_id, asset_id, inbox_message_id, subject, recipient, agency_contacts(email), agency_inbox_messages(connection_id, thread_id, rfc_message_id, subject, from_email)").eq("id", runId).eq("agency_id", agencyId).maybeSingle();
  if (!run) return false;
  const contact = (Array.isArray(run.agency_contacts) ? run.agency_contacts[0] : run.agency_contacts) as { email: string | null } | null;
  const msg = (Array.isArray(run.agency_inbox_messages) ? run.agency_inbox_messages[0] : run.agency_inbox_messages) as { connection_id: string; thread_id: string | null; rfc_message_id: string | null; subject: string | null; from_email: string | null } | null;
  const to = run.recipient ?? contact?.email;
  if (!to) return false;
  const { data: conns } = await db().from("agency_connections").select(`${PUBLIC_COLS}, agency_id, secret_enc, sync_cursor`).eq("agency_id", agencyId).eq("provider", "google").eq("status", "activa");
  const c = ((conns ?? []) as Conn[]).filter(canSend).sort((x, y) => (x.id === msg?.connection_id ? -1 : y.id === msg?.connection_id ? 1 : 0))[0];
  if (!c) return false;
  // Límite diario de envío de Google para esa cuenta (con margen): si se alcanza, se deja para mañana.
  const { count: today } = await db().from("agency_agent_runs").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("sent_connection_id", c.id).eq("sent_via", "gmail").gte("decided_at", new Date(Date.now() - 24 * 3_600_000).toISOString());
  if ((today ?? 0) >= gmailDailyLimit(c.account_email)) return "limite";
  const token = await tokenFor(c);
  if (!token) return false;
  const { data: ag } = await db().from("agencies").select("name").eq("id", agencyId).single();
  const sameThread = !!msg && msg.connection_id === c.id && !portalOf(msg.from_email);
  const raw = buildRaw({ to, subject: run.subject ?? replySubject(msg?.subject ?? ""), body: text, fromName: ag?.name ?? null, inReplyTo: sameThread ? msg?.rfc_message_id : null });
  await gmail.send(token, raw, sameThread ? msg?.thread_id : null);
  await db().from("agency_agent_runs").update({ status: "enviada", sent_via: "gmail", sent_connection_id: c.id, scheduled_send_at: null, draft: text, decided_by: userId, decided_at: new Date().toISOString() }).eq("agency_id", agencyId).eq("id", runId);
  await addActivity({ agency: { id: agencyId } as Agency, userId: userId as string }, { contact_id: run.contact_id, asset_id: run.asset_id, lead_id: run.lead_id, kind: "email", actor: userId ? "persona" : "ia", body: `${{ documentacion: "Recordatorio de documentación enviado", seguimiento: "Seguimiento enviado" }[run.agent_kind as string] ?? "Respuesta enviada"}${userId ? "" : " por el agente (automático)"}: «${text.slice(0, 400)}»` });
  if (run.lead_id) await db().from("agency_leads").update({ status: "contactado", updated_at: new Date().toISOString() }).eq("agency_id", agencyId).eq("id", run.lead_id).eq("status", "nuevo");
  // Con persona: la envió ella al aprobar. Sin persona: la envió el agente solo (modo autónomo).
  await audit({ agencyId, actor: userId ? "persona" : "ia", userId, action: "ia.envio", label: AGENT_NAME[run.agent_kind as string] ?? "Agente de IA", entity: "envio", entityId: runId, via: userId ? "panel" : "agente" });
  return true;
}

/** Envío sencillo desde el correo de la agencia (recordatorios y confirmaciones de visita). false si no se puede. */
export async function sendPlain(agencyId: string, to: string, subject: string, body: string): Promise<boolean | "limite"> {
  const { data: conns } = await db().from("agency_connections").select(`${PUBLIC_COLS}, agency_id, secret_enc, sync_cursor`).eq("agency_id", agencyId).eq("provider", "google").eq("status", "activa");
  const c = ((conns ?? []) as Conn[]).find(canSend);
  if (!c) return false;
  const { count: today } = await db().from("agency_agent_runs").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("sent_connection_id", c.id).eq("sent_via", "gmail").gte("decided_at", new Date(Date.now() - 24 * 3_600_000).toISOString());
  if ((today ?? 0) >= gmailDailyLimit(c.account_email)) return "limite";
  const token = await tokenFor(c);
  if (!token) return false;
  const { data: ag } = await db().from("agencies").select("name").eq("id", agencyId).single();
  await gmail.send(token, buildRaw({ to, subject, body, fromName: ag?.name ?? null }));
  await audit({ agencyId, actor: "sistema", action: "sistema.envio", label: subject.split(":")[0].slice(0, 80), via: "sistema" });
  return true;
}

/** Borra los datos de documentos caducados (30 días) de interesados que no han seguido adelante. */
export async function purgeLeadDocuments() {
  // aislado: limpieza global diaria de documentos caducados (todas las agencias)
  const { data } = await db().from("agency_lead_documents").select("id, agency_leads(status)").lt("expires_at", new Date().toISOString()).limit(5000);
  const ids = (data ?? []).filter((d) => { const l = (Array.isArray(d.agency_leads) ? d.agency_leads[0] : d.agency_leads) as { status: string } | null; return l?.status !== "ganado"; }).map((d) => d.id);
  // aislado: borra los ids caducados encontrados justo arriba
  for (let i = 0; i < ids.length; i += 500) await db().from("agency_lead_documents").delete().in("id", ids.slice(i, i + 500));
  return ids.length;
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
    if (w) await db().from("agency_connections").update({ watch_expires_at: w.expiresAt }).eq("agency_id", c.agency_id).eq("id", c.id);
  }
}

registerJob("gmail.sync", (j) => syncGoogle(String(j.payload.connectionId)));
registerJob("mail.process", (j) => processMail(String(j.payload.connectionId), String(j.payload.messageId)));
registerJob("mail.documents", (j) => processDocuments(String(j.payload.connectionId), String(j.payload.messageId), String(j.payload.leadId), j.payload.inboxId ? String(j.payload.inboxId) : null));

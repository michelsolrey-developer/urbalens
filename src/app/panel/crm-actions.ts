"use server";
import { requireMember } from "@/lib/agency/audit";
import { lredirect } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage } from "@/lib/agency/service";
import { addActivity, createContact, createLead, deleteContact, linkContact, setLeadStatus, unlinkContact, updateContact, updateLead, upsertContacts, type ContactInput, type ContactRole, type LeadStatus } from "@/lib/agency/crm";
import { parseContactsCsv } from "@/lib/agency/import";
import { syncFeed } from "@/lib/agency/feed";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (v: string) => { const n = Number(v.replace(/\./g, "").replace(",", ".")); return v && Number.isFinite(n) && n > 0 ? n : null; };
const err = (e: unknown, fallback: string): ActionState => ({ error: e instanceof Error ? e.message : fallback });

function contactFrom(fd: FormData): ContactInput {
  return {
    full_name: str(fd, "full_name"), email: str(fd, "email") || null, phone: str(fd, "phone") || null,
    id_doc: str(fd, "id_doc") || null, address: str(fd, "address") || null,
    roles: fd.getAll("roles").map(String), notes: str(fd, "notes") || null,
    legal_basis: (str(fd, "legal_basis") || "precontractual") as ContactInput["legal_basis"],
    marketing_consent: fd.get("marketing_consent") === "on",
  };
}

export async function createContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contacto.crear", "/panel/contactos");
  try {
    const r = await createContact(m, { ...contactFrom(fd), source: "manual" }, { allowDuplicate: fd.get("force") === "1" });
    if (!r.contact) return { error: `Ya existe un contacto con ese email o teléfono: ${r.duplicates.map((d) => d.full_name).join(", ")}. Ábrelo o confirma que es otra persona.`, data: { duplicates: r.duplicates } };
    const assetId = str(fd, "asset_id"), role = str(fd, "role");
    if (assetId && role) await linkContact(m, assetId, r.contact.id, role as ContactRole);
    revalidatePath("/panel/contactos");
    if (assetId) { revalidatePath(`/panel/inmuebles/${assetId}`); return { ok: true, message: "Contacto creado y vinculado." }; }
    return lredirect(`/panel/contactos/${r.contact.id}`);
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect
    return err(e, "No se pudo crear el contacto.");
  }
}

export async function updateContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contacto.editar", "/panel/contactos");
  try { await updateContact(m, str(fd, "id"), contactFrom(fd)); } catch (e) { return err(e, "No se pudo guardar."); }
  revalidatePath(`/panel/contactos/${str(fd, "id")}`);
  return { ok: true, message: "Contacto guardado." };
}

export async function deleteContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contacto.suprimir", "/panel/contactos");
  if (!canManage(m)) return { error: "Solo los administradores pueden suprimir contactos." };
  try { await deleteContact(m, str(fd, "id")); } catch (e) { return err(e, "No se pudo suprimir."); }
  revalidatePath("/panel/contactos");
  return lredirect("/panel/contactos?suprimido=1");
}

export async function linkContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contacto.vincular", "/panel");
  const assetId = str(fd, "asset_id");
  try { await linkContact(m, assetId, str(fd, "contact_id"), str(fd, "role") as ContactRole); } catch (e) { return err(e, "No se pudo vincular."); }
  revalidatePath(`/panel/inmuebles/${assetId}`);
  return { ok: true, message: "Contacto vinculado." };
}

export async function unlinkContactAction(fd: FormData) {
  const m = await requireMember("contacto.desvincular", "/panel");
  await unlinkContact(m, str(fd, "asset_id"), str(fd, "contact_id"), str(fd, "role"));
  revalidatePath(`/panel/inmuebles/${str(fd, "asset_id")}`);
}

export async function createLeadAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("oportunidad.crear", "/panel/leads");
  try {
    let contactId = str(fd, "contact_id");
    if (!contactId) {
      const kind = str(fd, "kind") || "comprador";
      const r = await createContact(m, { ...contactFrom(fd), roles: [kind], source: "manual" }, { allowDuplicate: fd.get("force") === "1" });
      if (!r.contact) return { error: `Ya existe un contacto con ese email o teléfono: ${r.duplicates.map((d) => d.full_name).join(", ")}. Elígelo en la lista o confirma que es otra persona.` };
      contactId = r.contact.id;
    }
    await createLead(m, { contact_id: contactId, asset_id: str(fd, "asset_id") || null, kind: (str(fd, "kind") || "comprador") as "comprador", budget: num(str(fd, "budget")), zone: str(fd, "zone") || null, needs: str(fd, "needs") || null, source: str(fd, "source") || "manual" });
  } catch (e) { return err(e, "No se pudo crear la oportunidad."); }
  revalidatePath("/panel/leads");
  return { ok: true, message: "Oportunidad creada." };
}

export async function setLeadStatusAction(fd: FormData) {
  const m = await requireMember("oportunidad.mover", "/panel/leads");
  await setLeadStatus(m, str(fd, "id"), str(fd, "status") as LeadStatus, str(fd, "lost_reason") || null);
  revalidatePath("/panel/leads");
  const back = str(fd, "back");
  if (back.startsWith("/panel/")) revalidatePath(back);
}

export async function addActivityAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("actividad.crear", "/panel");
  const body = str(fd, "body");
  if (body.length < 2) return { error: "Escribe la nota." };
  const due = str(fd, "due_at");
  try { await addActivity(m, { contact_id: str(fd, "contact_id") || null, asset_id: str(fd, "asset_id") || null, lead_id: str(fd, "lead_id") || null, kind: str(fd, "kind") || "nota", body, due_at: due ? new Date(due).toISOString() : null }); }
  catch (e) { return err(e, "No se pudo guardar."); }
  const back = str(fd, "back");
  if (back.startsWith("/panel/")) revalidatePath(back);
  return { ok: true, message: "Guardado." };
}

export async function completeTaskAction(fd: FormData) {
  const m = await requireMember("actividad.hecha", "/panel");
  await createAdminClient().from("agency_activities").update({ done_at: new Date().toISOString() }).eq("id", str(fd, "id")).eq("agency_id", m.agency.id);
  const back = str(fd, "back");
  if (back.startsWith("/panel")) revalidatePath(back);
}

export async function importContactsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contacto.importar", "/panel/importar");
  const r = parseContactsCsv(str(fd, "csv"));
  if (!r.rows.length) return { error: "No hay filas con nombre. Revisa que la primera fila tenga las cabeceras (nombre, email, teléfono…)." };
  try {
    const out = await upsertContacts(m.agency, m.userId, r.rows, "csv");
    revalidatePath("/panel/contactos");
    return { ok: true, message: `${out.created} contactos nuevos, ${out.updated} actualizados${out.skipped ? `, ${out.skipped} omitidos` : ""}.` };
  } catch (e) { return err(e, "No se pudo importar."); }
}

export async function syncFeedAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("crm.sincronizar", "/panel/importar");
  if (!canManage(m)) return { error: "Solo los administradores pueden conectar el CRM." };
  const r = await syncFeed(m.agency.id, str(fd, "feed_url"));
  revalidatePath("/panel/importar");
  if (!r.ok) return { error: r.error };
  revalidatePath("/panel");
  return { ok: true, message: `Feed leído: ${r.total} inmuebles, ${r.created} dados de alta o actualizados${r.duplicates ? `, ${r.duplicates} ya estaban (misma referencia catastral)` : ""}. Generando informes…`, data: { imported: r.created } };
}

/** Una persona confirma los datos sensibles que extrajo el lector de documentos. */
export async function confirmDocumentAction(fd: FormData) {
  const m = await requireMember("documento.confirmar", "/panel");
  const id = str(fd, "id"), assetId = str(fd, "asset_id");
  const db = createAdminClient();
  const { data: doc } = await db.from("agency_documents").select("kind").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!doc) return;
  await db.from("agency_documents").update({ needs_review: false, reviewed_at: new Date().toISOString(), reviewed_by: m.userId }).eq("agency_id", m.agency.id).eq("id", id);
  await db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: assetId, kind: "sistema", actor: "sistema", section: "documentacion", body: `Datos del documento confirmados por ${m.email ?? "la agencia"}.`, done_at: new Date().toISOString(), created_by: m.userId });
  revalidatePath(`/panel/inmuebles/${assetId}`);
}

/** Crea (o renueva) el enlace de subida para el propietario o el administrador de un inmueble. */
export async function createUploadLinkAction(fd: FormData) {
  const m = await requireMember("documento.enlace", "/panel");
  const assetId = str(fd, "asset_id");
  const audience = str(fd, "audience") === "administrador" ? "administrador" : "propietario";
  const { getAssetForMember } = await import("@/lib/agency/service");
  if (!(await getAssetForMember(m, assetId))) return;
  const { createLink } = await import("@/lib/agency/upload-links");
  await createLink(m, assetId, audience, str(fd, "contact_id") || null);
  revalidatePath(`/panel/inmuebles/${assetId}`);
}

/** Mover una oportunidad de etapa desde el tablero (arrastrar y soltar). */
export async function moveLeadAction(id: string, status: string, lostReason: string | null): Promise<ActionState> {
  const m = await requireMember("oportunidad.mover", "/panel/leads");
  const { LEAD_STATUS } = await import("@/lib/agency/crm");
  if (!LEAD_STATUS.some(([k]) => k === status)) return { error: "Etapa no válida." };
  try { await setLeadStatus(m, id, status as LeadStatus, lostReason); } catch (e) { return err(e, "No se pudo mover la oportunidad."); }
  revalidatePath("/panel/leads");
  revalidatePath("/panel");
  return { ok: true };
}

export type LeadDetail = {
  id: string; kind: string; status: string; budget: number | null; zone: string | null; needs: string | null; source: string; lost_reason: string | null;
  created_at: string; stage_changed_at: string | null; contact: { id: string; name: string; phone: string | null; email: string | null } | null;
  asset: { id: string; label: string } | null; activity: { id: string; kind: string; body: string; at: string; done: boolean; actor: string | null }[];
};

/** Ficha de una oportunidad para abrirla sin cambiar de página. */
export async function getLeadAction(id: string): Promise<LeadDetail | null> {
  const m = await requireMember("oportunidad.ver", "/panel/leads");
  const db = createAdminClient();
  const [{ data: l }, { data: acts }] = await Promise.all([
    db.from("agency_leads").select("id, kind, status, budget, zone, needs, source, lost_reason, created_at, stage_changed_at, agency_contacts(id, full_name, phone, email), agency_assets(id, address, title)").eq("id", id).eq("agency_id", m.agency.id).maybeSingle(),
    db.from("agency_activities").select("id, kind, body, due_at, done_at, actor, created_at").eq("lead_id", id).eq("agency_id", m.agency.id).order("created_at", { ascending: false }).limit(30),
  ]);
  if (!l) return null;
  const one = <T,>(x: T | T[] | null) => (Array.isArray(x) ? x[0] ?? null : x);
  const c = one(l.agency_contacts) as { id: string; full_name: string; phone: string | null; email: string | null } | null;
  const a = one(l.agency_assets) as { id: string; address: string | null; title: string | null } | null;
  return {
    id: l.id, kind: l.kind, status: l.status, budget: l.budget ? Number(l.budget) : null, zone: l.zone, needs: l.needs, source: l.source, lost_reason: l.lost_reason,
    created_at: l.created_at, stage_changed_at: l.stage_changed_at, contact: c ? { id: c.id, name: c.full_name, phone: c.phone, email: c.email } : null,
    asset: a ? { id: a.id, label: a.title || a.address || "Inmueble" } : null,
    activity: (acts ?? []).map((x) => ({ id: x.id, kind: x.kind, body: x.body, at: x.due_at ?? x.created_at, done: !!x.done_at, actor: x.actor })),
  };
}

export async function updateLeadAction(id: string, i: { kind?: "comprador" | "inquilino" | "propietario"; budget?: number | null; zone?: string | null; needs?: string | null }): Promise<ActionState> {
  const m = await requireMember("oportunidad.editar", "/panel/leads");
  try { await updateLead(m, id, i); } catch (e) { return err(e, "No se pudo guardar."); }
  revalidatePath("/panel/leads");
  return { ok: true, message: "Guardado." };
}

/** Nota rápida en una oportunidad (también queda en la ficha del contacto). */
export async function leadNoteAction(id: string, kind: string, body: string): Promise<ActionState> {
  const m = await requireMember("oportunidad.nota", "/panel/leads");
  if (body.trim().length < 2) return { error: "Escribe la nota." };
  if (!["nota", "llamada", "email", "whatsapp"].includes(kind)) return { error: "Tipo no válido." };
  const { data: l } = await createAdminClient().from("agency_leads").select("contact_id, asset_id").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!l) return { error: "Oportunidad no encontrada." };
  try { await addActivity(m, { contact_id: l.contact_id, asset_id: l.asset_id, lead_id: id, kind, body: body.trim() }); } catch (e) { return err(e, "No se pudo guardar."); }
  revalidatePath(`/panel/contactos/${l.contact_id}`);
  return { ok: true, message: "Nota guardada." };
}

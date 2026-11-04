"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { addActivity, createContact, createLead, deleteContact, linkContact, setLeadStatus, unlinkContact, updateContact, upsertContacts, type ContactInput, type ContactRole, type LeadStatus } from "@/lib/agency/crm";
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
  const m = await requireMembership("/panel/contactos");
  try {
    const r = await createContact(m, { ...contactFrom(fd), source: "manual" }, { allowDuplicate: fd.get("force") === "1" });
    if (!r.contact) return { error: `Ya existe un contacto con ese email o teléfono: ${r.duplicates.map((d) => d.full_name).join(", ")}. Ábrelo o confirma que es otra persona.`, data: { duplicates: r.duplicates } };
    const assetId = str(fd, "asset_id"), role = str(fd, "role");
    if (assetId && role) await linkContact(m, assetId, r.contact.id, role as ContactRole);
    revalidatePath("/panel/contactos");
    if (assetId) { revalidatePath(`/panel/inmuebles/${assetId}`); return { ok: true, message: "Contacto creado y vinculado." }; }
    redirect(`/panel/contactos/${r.contact.id}`);
  } catch (e) {
    if (e && typeof e === "object" && "digest" in e) throw e; // redirect
    return err(e, "No se pudo crear el contacto.");
  }
}

export async function updateContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel/contactos");
  try { await updateContact(m, str(fd, "id"), contactFrom(fd)); } catch (e) { return err(e, "No se pudo guardar."); }
  revalidatePath(`/panel/contactos/${str(fd, "id")}`);
  return { ok: true, message: "Contacto guardado." };
}

export async function deleteContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel/contactos");
  if (!canManage(m)) return { error: "Solo los administradores pueden suprimir contactos." };
  try { await deleteContact(m, str(fd, "id")); } catch (e) { return err(e, "No se pudo suprimir."); }
  revalidatePath("/panel/contactos");
  redirect("/panel/contactos?suprimido=1");
}

export async function linkContactAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel");
  const assetId = str(fd, "asset_id");
  try { await linkContact(m, assetId, str(fd, "contact_id"), str(fd, "role") as ContactRole); } catch (e) { return err(e, "No se pudo vincular."); }
  revalidatePath(`/panel/inmuebles/${assetId}`);
  return { ok: true, message: "Contacto vinculado." };
}

export async function unlinkContactAction(fd: FormData) {
  const m = await requireMembership("/panel");
  await unlinkContact(m, str(fd, "asset_id"), str(fd, "contact_id"), str(fd, "role"));
  revalidatePath(`/panel/inmuebles/${str(fd, "asset_id")}`);
}

export async function createLeadAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel/leads");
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
  const m = await requireMembership("/panel/leads");
  await setLeadStatus(m, str(fd, "id"), str(fd, "status") as LeadStatus, str(fd, "lost_reason") || null);
  revalidatePath("/panel/leads");
  const back = str(fd, "back");
  if (back.startsWith("/panel/")) revalidatePath(back);
}

export async function addActivityAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel");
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
  const m = await requireMembership("/panel");
  await createAdminClient().from("agency_activities").update({ done_at: new Date().toISOString() }).eq("id", str(fd, "id")).eq("agency_id", m.agency.id);
  const back = str(fd, "back");
  if (back.startsWith("/panel")) revalidatePath(back);
}

export async function importContactsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel/importar");
  const r = parseContactsCsv(str(fd, "csv"));
  if (!r.rows.length) return { error: "No hay filas con nombre. Revisa que la primera fila tenga las cabeceras (nombre, email, teléfono…)." };
  try {
    const out = await upsertContacts(m.agency, m.userId, r.rows, "csv");
    revalidatePath("/panel/contactos");
    return { ok: true, message: `${out.created} contactos nuevos, ${out.updated} actualizados${out.skipped ? `, ${out.skipped} omitidos` : ""}.` };
  } catch (e) { return err(e, "No se pudo importar."); }
}

export async function syncFeedAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel/importar");
  if (!canManage(m)) return { error: "Solo los administradores pueden conectar el CRM." };
  const r = await syncFeed(m.agency.id, str(fd, "feed_url"));
  revalidatePath("/panel/importar");
  if (!r.ok) return { error: r.error };
  revalidatePath("/panel");
  return { ok: true, message: `Feed leído: ${r.total} inmuebles, ${r.created} dados de alta o actualizados${r.duplicates ? `, ${r.duplicates} ya estaban (misma referencia catastral)` : ""}. Generando informes…`, data: { imported: r.created } };
}

/** Una persona confirma los datos sensibles que extrajo el lector de documentos. */
export async function confirmDocumentAction(fd: FormData) {
  const m = await requireMembership("/panel");
  const id = str(fd, "id"), assetId = str(fd, "asset_id");
  const db = createAdminClient();
  const { data: doc } = await db.from("agency_documents").select("kind").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!doc) return;
  await db.from("agency_documents").update({ needs_review: false, reviewed_at: new Date().toISOString(), reviewed_by: m.userId }).eq("id", id);
  await db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: assetId, kind: "sistema", actor: "sistema", section: "documentacion", body: `Datos del documento confirmados por ${m.email ?? "la agencia"}.`, done_at: new Date().toISOString(), created_by: m.userId });
  revalidatePath(`/panel/inmuebles/${assetId}`);
}

/** Crea (o renueva) el enlace de subida para el propietario o el administrador de un inmueble. */
export async function createUploadLinkAction(fd: FormData) {
  const m = await requireMembership("/panel");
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
  const m = await requireMembership("/panel/leads");
  const { LEAD_STATUS } = await import("@/lib/agency/crm");
  if (!LEAD_STATUS.some(([k]) => k === status)) return { error: "Etapa no válida." };
  try { await setLeadStatus(m, id, status as LeadStatus, lostReason); } catch (e) { return err(e, "No se pudo mover la oportunidad."); }
  revalidatePath("/panel/leads");
  revalidatePath("/panel");
  return { ok: true };
}

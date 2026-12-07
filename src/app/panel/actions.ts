"use server";
import { auditMember, requireMember } from "@/lib/agency/audit";
import { lredirect } from "@/i18n/server";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { DOC_LABEL, type DocKind } from "@/lib/agency/alerts";
import { parseCrmCsv } from "@/lib/agency/import";
import {
  acceptInvite, addAssets, addDocument, assertWritable, canManage, createAgency, createApiKey, createShare, currentUser, getMembership,
  HEX, inviteMember, normalizeOperation, recomputeAgency, setMemberRole,
} from "@/lib/agency/service";
import { ASSIGNABLE, ROLE_LABEL, type Role } from "@/lib/agency/roles-core";
import { AGENCY_ONLY, claimAccountType } from "@/lib/accounts";
import { agencyAccess } from "@/lib/accounts-core";
import { DocumentRejected } from "@/lib/agency/service";
import { deleteAssetWithFiles } from "@/lib/agency/files";

export type ActionState = { ok?: boolean; error?: string; message?: string; data?: Record<string, unknown> };

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const numOrNull = (v: string) => { const n = Number(v.replace(/\./g, "").replace(",", ".")); return v && Number.isFinite(n) && n > 0 ? n : null; };
const url = z.string().url().or(z.literal(""));

async function origin() {
  const h = await headers();
  return `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

/* ------------------------------ Alta de agencia ------------------------------ */

const AgencyForm = z.object({
  name: z.string().min(2, "Escribe el nombre de la agencia.").max(80),
  brand_color: z.string().regex(HEX, "El color debe ser un hexadecimal como #0F5B57."),
  logo_url: url, website: url,
  contact_email: z.string().email("Email de contacto no válido.").or(z.literal("")),
  contact_phone: z.string().max(30),
});

export async function createAgencyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const user = await currentUser();
  if (!user) return lredirect("/login?tipo=agencia&next=/panel/alta");
  if (await getMembership(user.id)) return lredirect("/panel");
  if ((await claimAccountType(user.id, "agencia")) !== "agencia") return { error: AGENCY_ONLY };
  const parsed = AgencyForm.safeParse({ name: str(fd, "name"), brand_color: str(fd, "brand_color") || "#0F5B57", logo_url: str(fd, "logo_url"), website: str(fd, "website"), contact_email: str(fd, "contact_email"), contact_phone: str(fd, "contact_phone") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  try { await createAgency(user.id, parsed.data); } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo crear la agencia." }; }
  return lredirect("/panel");
}

export async function updateAgencyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("agencia.marca", "/panel/ajustes");
  if (!canManage(m)) return { error: "Solo los administradores pueden cambiar la marca." };
  const parsed = AgencyForm.safeParse({ name: str(fd, "name"), brand_color: str(fd, "brand_color"), logo_url: str(fd, "logo_url"), website: str(fd, "website"), contact_email: str(fd, "contact_email"), contact_phone: str(fd, "contact_phone") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { error } = await createAdminClient().from("agencies").update({ ...parsed.data, logo_url: parsed.data.logo_url || null, website: parsed.data.website || null, contact_email: parsed.data.contact_email || null, contact_phone: parsed.data.contact_phone || null }).eq("id", m.agency.id);
  if (error) return { error: error.message };
  revalidatePath("/panel", "layout");
  return { ok: true, message: "Marca guardada." };
}

/* ------------------------------ Cartera ------------------------------ */

export async function addAssetAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("inmueble.crear", "/panel/inmuebles/nuevo");
  const query = str(fd, "query");
  if (query.length < 5) return { error: "Escribe la dirección (calle y número) o la referencia catastral." };
  const isRc = /^[0-9A-Z]{14}([0-9A-Z]{6})?$/i.test(query.replace(/\s/g, ""));
  let ids: string[];
  try {
  ({ ids } = await addAssets(m.agency.id, [{
    external_ref: str(fd, "external_ref") || null,
    address: isRc ? null : query, ref_catastral: isRc ? query : null,
    floor: str(fd, "floor") || null, door: str(fd, "door") || null,
    operation: normalizeOperation(str(fd, "operation")), price: numOrNull(str(fd, "price")), m2: numOrNull(str(fd, "m2")),
    title: str(fd, "title") || null,
  }], { source: "manual", agentId: m.userId }));
  } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo añadir el inmueble." }; }
  if (!ids.length) return { error: "Ese inmueble ya está en tu cartera (misma referencia catastral). Búscalo en Inmuebles." };
  revalidatePath("/panel");
  return lredirect(`/panel/inmuebles/${ids[0]}?generar=1`);
}

export async function previewImportAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireMember("importar.previsualizar", "/panel/importar");
  const text = str(fd, "csv");
  if (text.length < 10) return { error: "Pega el contenido del CSV o elige un archivo." };
  const r = parseCrmCsv(text);
  if (!r.rows.length) return { error: "No encontramos columnas de dirección ni de referencia catastral. Revisa las cabeceras." };
  return { ok: true, data: { columns: r.columns, total: r.total, valid: r.rows.length, sample: r.rows.slice(0, 5), csv: text } };
}

export async function importAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("inmueble.importar", "/panel/importar");
  const r = parseCrmCsv(str(fd, "csv"));
  if (!r.rows.length) return { error: "No hay filas válidas." };
  if (r.rows.length > 500) return { error: "Importa como máximo 500 inmuebles por vez." };
  let ids: string[], skipped: number, duplicates: number;
  try { ({ ids, skipped, duplicates } = await addAssets(m.agency.id, r.rows, { source: "csv", agentId: m.userId })); }
  catch (e) { return { error: e instanceof Error ? e.message : "No se pudo importar." }; }
  revalidatePath("/panel");
  return { ok: true, message: `${ids.length} inmuebles importados${skipped ? `, ${skipped} filas sin dirección` : ""}${duplicates ? `, ${duplicates} ya estaban en la cartera (misma referencia catastral)` : ""}. Generando informes…`, data: { imported: ids.length } };
}

export async function deleteAssetAction(fd: FormData) {
  const m = await requireMember("inmueble.borrar", "/panel");
  if (!canManage(m) || !agencyAccess(m.agency).writable) return;
  await deleteAssetWithFiles(m.agency.id, str(fd, "id"));
  revalidatePath("/panel");
  return lredirect("/panel");
}

export async function retryAssetAction(fd: FormData) {
  const m = await requireMember("inmueble.reintentar", "/panel");
  assertWritable(m.agency);
  const id = str(fd, "id");
  await createAdminClient().from("agency_assets").update({ report_status: "pendiente", report_error: null }).eq("id", id).eq("agency_id", m.agency.id);
  return lredirect(`/panel/inmuebles/${id}?generar=1`);
}

export async function refreshAlertsAction() {
  const m = await requireMember("inmueble.alertas", "/panel");
  await recomputeAgency(m.agency.id);
  revalidatePath("/panel");
}

/* ------------------------------ Expediente ------------------------------ */

const KINDS = Object.keys(DOC_LABEL) as DocKind[];

export async function addDocumentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("documento.subir", "/panel");
  const assetId = str(fd, "asset_id");
  const kind = str(fd, "kind") as DocKind;
  const text = str(fd, "text");
  if (!KINDS.includes(kind)) return { error: "Tipo de documento no válido." };
  if (text.length < 60) return { error: "Pega al menos un párrafo del documento." };
  if (text.length > 80_000) return { error: "El texto es demasiado largo (máx. 80.000 caracteres)." };
  try {
    const r = await addDocument(m, assetId, kind, text);
    revalidatePath(`/panel/inmuebles/${assetId}`);
    return { ok: true, message: `${DOC_LABEL[kind]} añadido${r.expires ? `; caduca el ${r.expires}` : ""}.` };
  } catch (e) {
    if (e instanceof DocumentRejected) return { error: e.message };
    console.error("addDocument", e);
    return { error: "No hemos podido leer el documento. Vuelve a intentarlo." };
  }
}

export async function deleteDocumentAction(fd: FormData) {
  const m = await requireMember("documento.borrar", "/panel");
  const db = createAdminClient();
  const assetId = str(fd, "asset_id");
  await db.from("agency_documents").delete().eq("id", str(fd, "id")).eq("agency_id", m.agency.id);
  const { recomputeAlerts } = await import("@/lib/agency/service");
  await recomputeAlerts(assetId);
  revalidatePath(`/panel/inmuebles/${assetId}`);
}

export async function shareAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("informe.compartir", "/panel");
  const comment = str(fd, "comment");
  if (comment.length > 2000) return { error: "El comentario es demasiado largo (máx. 2.000 caracteres)." };
  try {
    const token = await createShare(m, str(fd, "asset_id"), comment, str(fd, "agent_name"));
    revalidatePath(`/panel/inmuebles/${str(fd, "asset_id")}`);
    return { ok: true, data: { url: `${await origin()}/r/${token}` } };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "No se pudo crear el enlace." };
  }
}

export async function revokeShareAction(fd: FormData) {
  const m = await requireMember("informe.revocar", "/panel");
  await createAdminClient().from("agency_shares").update({ revoked_at: new Date().toISOString() }).eq("id", str(fd, "id")).eq("agency_id", m.agency.id);
  revalidatePath(`/panel/inmuebles/${str(fd, "asset_id")}`);
  revalidatePath("/panel/compartidos");
}

/* ------------------------------ Equipo ------------------------------ */

export async function inviteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("equipo.invitar", "/panel/equipo");
  if (!canManage(m)) return { error: "Solo los administradores pueden invitar." };
  const email = z.string().email().safeParse(str(fd, "email"));
  if (!email.success) return { error: "Email no válido." };
  // Quien entra nuevo empieza en Lectura salvo que se elija otro rol.
  const asked = str(fd, "role");
  const role = (ASSIGNABLE as string[]).includes(asked) ? (asked as (typeof ASSIGNABLE)[number]) : "viewer";
  const r = await inviteMember(m, email.data, role, await origin());
  revalidatePath("/panel/equipo");
  return { ok: true, data: { link: r.link }, message: "Invitación creada. Envía este enlace al agente:" };
}

export async function removeMemberAction(fd: FormData) {
  const m = await requireMember("equipo.quitar", "/panel/equipo");
  const userId = str(fd, "user_id");
  if (!canManage(m) || userId === m.userId) return;
  await createAdminClient().from("agency_members").delete().eq("agency_id", m.agency.id).eq("user_id", userId).neq("role", "owner");
  revalidatePath("/panel/equipo");
}

export async function changeRoleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const userId = str(fd, "user_id");
  const m = await requireMember("equipo.rol", "/panel/equipo", { entity: "miembro", id: userId });
  const role = str(fd, "role");
  if (!(ASSIGNABLE as string[]).includes(role)) return { error: "Rol no válido." };
  try {
    const prev = await setMemberRole(m, userId, role as (typeof ASSIGNABLE)[number]);
    await auditMember(m, "equipo.rol", { entity: "miembro", entityId: userId, label: `${ROLE_LABEL[prev][0]} → ${ROLE_LABEL[role as Role][0]}` });
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
  revalidatePath("/panel/equipo");
  return { ok: true, message: "Rol cambiado." };
}

export async function acceptInviteAction(fd: FormData) {
  const token = str(fd, "token");
  const user = await currentUser();
  if (!user) return lredirect(`/login?next=/panel/unirse/${token}`);
  const r = await acceptInvite(token, user);
  if (!r.ok) return lredirect(`/panel/unirse/${token}?error=${encodeURIComponent(r.error)}`);
  return lredirect("/panel");
}

/* ------------------------------ API ------------------------------ */

export async function createApiKeyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("clave.crear", "/panel/ajustes");
  if (!canManage(m)) return { error: "Solo los administradores pueden crear claves." };
  const key = await createApiKey(m, str(fd, "name") || "CRM");
  revalidatePath("/panel/ajustes", "layout");
  return { ok: true, data: { key } };
}

export async function revokeApiKeyAction(fd: FormData) {
  const m = await requireMember("clave.revocar", "/panel/ajustes");
  if (!canManage(m)) return;
  await createAdminClient().from("agency_api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", str(fd, "id")).eq("agency_id", m.agency.id);
  revalidatePath("/panel/ajustes", "layout");
}

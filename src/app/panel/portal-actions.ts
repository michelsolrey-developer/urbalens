"use server";
import { requireMember } from "@/lib/agency/audit";
import { revalidatePath } from "next/cache";

import { ensureFeedToken, PortalData, savePortalConnection, savePortalData, setPublish } from "@/lib/agency/portals";
import { CRED_FIELDS, parseCredentials, PORTALS, type PortalId } from "@/lib/agency/portals-core";
import type { ActionState } from "./actions";

const UUID = /^[0-9a-f-]{36}$/i;
const fail = (e: unknown, fallback: string): ActionState => ({ error: e instanceof Error ? e.message : fallback });
const refreshSettings = () => revalidatePath("/panel/ajustes", "layout");

/** Datos del anuncio para portales (tipo, habitaciones, características, estado y publicar). */
export async function savePortalDataAction(assetId: string, input: unknown): Promise<ActionState> {
  if (!UUID.test(assetId)) return { error: "Datos no válidos." };
  const parsed = PortalData.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const m = await requireMember("portal.datos", "/panel");
  try { await savePortalData(m, assetId, parsed.data); } catch (e) { return fail(e, "No se pudo guardar."); }
  revalidatePath(`/panel/inmuebles/${assetId}`);
  revalidatePath("/panel/inmuebles");
  return { ok: true, message: "Guardado." };
}

/** Publicar o quitar de los portales desde la lista de inmuebles. */
export async function togglePublishAction(fd: FormData) {
  const id = String(fd.get("id") ?? "");
  if (!UUID.test(id)) return;
  const m = await requireMember("anuncio.publicar", "/panel/inmuebles");
  await setPublish(m, id, fd.get("on") === "1");
  revalidatePath("/panel/inmuebles");
  revalidatePath(`/panel/inmuebles/${id}`);
}

/** Crea (o cambia) el enlace secreto del feed de la agencia. Cambiarlo deja de funcionar el anterior. */
export async function feedTokenAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("portal.feed", "/panel/ajustes/portales");
  try { await ensureFeedToken(m, fd.get("regenerate") === "1"); } catch (e) { return fail(e, "No se pudo crear el enlace."); }
  refreshSettings();
  return { ok: true, message: fd.get("regenerate") === "1" ? "Enlace cambiado: actualízalo en los portales." : "Enlace del feed creado." };
}

/** Estado de un portal y sus claves de conexión (clave de API, usuario…). */
export async function portalConnectionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const portal = String(fd.get("portal") ?? "") as PortalId;
  if (!(portal in PORTALS)) return { error: "Portal no válido." };
  const status = String(fd.get("status") ?? "") as "pendiente" | "solicitado" | "activo" | "pausado";
  if (!["pendiente", "solicitado", "activo", "pausado"].includes(status)) return { error: "Estado no válido." };
  const m = await requireMember("portal.conexion", "/panel/ajustes/portales");
  let credentials: Record<string, string> | null | undefined;
  if (fd.get("save_credentials") === "1") {
    const c = parseCredentials(portal, Object.fromEntries(Object.keys(CRED_FIELDS).map((k) => [k, fd.get(k)])));
    if (!c.ok) return { error: c.error };
    credentials = c.credentials as Record<string, string>;
  }
  if (fd.get("clear_credentials") === "1") credentials = null;
  try { await savePortalConnection(m, portal, { status, ...(credentials !== undefined ? { credentials } : {}) }); } catch (e) { return fail(e, "No se pudo guardar."); }
  refreshSettings();
  return { ok: true, message: credentials ? "Claves guardadas." : credentials === null ? "Claves borradas." : "Guardado." };
}

"use server";
import { revalidatePath } from "next/cache";
import { requireMembership } from "@/lib/agency/service";
import { ensureFeedToken, FotocasaCredentials, PortalData, savePortalConnection, savePortalData } from "@/lib/agency/portals";
import { PORTALS, type PortalId } from "@/lib/agency/portals-core";
import type { ActionState } from "./actions";

const UUID = /^[0-9a-f-]{36}$/i;
const fail = (e: unknown, fallback: string): ActionState => ({ error: e instanceof Error ? e.message : fallback });

/** Datos del anuncio para portales (tipo, habitaciones, características, estado y publicar). */
export async function savePortalDataAction(assetId: string, input: unknown): Promise<ActionState> {
  if (!UUID.test(assetId)) return { error: "Datos no válidos." };
  const parsed = PortalData.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Datos no válidos." };
  const m = await requireMembership("/panel");
  try { await savePortalData(m, assetId, parsed.data); } catch (e) { return fail(e, "No se pudo guardar."); }
  revalidatePath(`/panel/inmuebles/${assetId}`);
  return { ok: true, message: "Guardado." };
}

/** Crea (o cambia) el enlace secreto del feed de la agencia. Cambiarlo deja de funcionar el anterior. */
export async function feedTokenAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMembership("/panel/ajustes");
  try { await ensureFeedToken(m, fd.get("regenerate") === "1"); } catch (e) { return fail(e, "No se pudo crear el enlace."); }
  revalidatePath("/panel/ajustes");
  return { ok: true, message: fd.get("regenerate") === "1" ? "Enlace cambiado: actualízalo en los portales." : "Enlace del feed creado." };
}

/** Estado de un portal y, para Fotocasa, las claves que da el portal. */
export async function portalConnectionAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const portal = String(fd.get("portal") ?? "") as PortalId;
  if (!(portal in PORTALS)) return { error: "Portal no válido." };
  const status = String(fd.get("status") ?? "") as "pendiente" | "solicitado" | "activo" | "pausado";
  if (!["pendiente", "solicitado", "activo", "pausado"].includes(status)) return { error: "Estado no válido." };
  const m = await requireMembership("/panel/ajustes");
  let credentials: Record<string, string> | null | undefined;
  if (portal === "fotocasa" && fd.get("save_credentials") === "1") {
    const c = FotocasaCredentials.safeParse(Object.fromEntries(["api_key", "user", "password", "agency_id", "agent_id"].map((k) => [k, String(fd.get(k) ?? "")])));
    if (!c.success) return { error: c.error.issues[0]?.message ?? "Datos no válidos." };
    credentials = Object.fromEntries(Object.entries(c.data).filter(([, v]) => v));
  }
  if (fd.get("clear_credentials") === "1") credentials = null;
  try { await savePortalConnection(m, portal, { status, ...(credentials !== undefined ? { credentials } : {}) }); } catch (e) { return fail(e, "No se pudo guardar."); }
  revalidatePath("/panel/ajustes");
  return { ok: true, message: "Guardado." };
}

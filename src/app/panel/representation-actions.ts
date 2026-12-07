"use server";
import { requireMember } from "@/lib/agency/audit";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, getAssetForMember } from "@/lib/agency/service";
import { getPower, prepareProcedure, requestPower, setPowerStatus, updateProcedure } from "@/lib/agency/representation";
import type { Scope } from "@/lib/agency/representation-core";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const back = (id: string) => revalidatePath(`/panel/inmuebles/${id}`);
const err = (e: unknown, f: string): ActionState => ({ error: e instanceof Error ? e.message : f });

export async function requestPowerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("representacion.pedir", "/panel");
  const assetId = str(fd, "asset_id");
  if (!(await getAssetForMember(m, assetId))) return { error: "Inmueble no encontrado." };
  const scopes = fd.getAll("scopes").map(String).filter((s): s is Scope => ["ibi", "cedula", "catastro"].includes(s));
  try { await requestPower(m, assetId, str(fd, "contact_id") || null, scopes); } catch (e) { return err(e, "No se pudo crear la autorización."); }
  back(assetId);
  return { ok: true, message: "Autorización preparada: envía el mensaje al propietario." };
}

export async function powerStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("representacion.estado", "/panel");
  const p = await getPower(m, str(fd, "id"));
  if (!p) return { error: "Autorización no encontrada." };
  const status = str(fd, "status");
  if (status !== "verificado" && status !== "rechazado" && status !== "revocado") return { error: "Estado no válido." };
  if (status === "verificado" && fd.get("checked") !== "on") return { error: "Confirma que has comprobado el poder en el registro o el documento firmado." };
  const exp = str(fd, "expires_at");
  try { await setPowerStatus(m, p, status, exp || null); } catch (e) { return err(e, "No se pudo guardar."); }
  back(p.asset_id);
  return { ok: true, message: status === "verificado" ? "Autorización verificada: ya puedes preparar los trámites." : "Guardado." };
}

export async function prepareProcedureAction(fd: FormData) {
  const m = await requireMember("tramite.preparar", "/panel");
  const assetId = str(fd, "asset_id");
  await prepareProcedure(m, assetId, str(fd, "kind") as Scope);
  back(assetId);
}

export async function procedureStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("tramite.estado", "/panel");
  const status = str(fd, "status");
  if (status !== "presentado" && status !== "recibido" && status !== "rechazado") return { error: "Estado no válido." };
  try { await updateProcedure(m, str(fd, "id"), status, { entryNumber: str(fd, "entry_number") || null, notes: str(fd, "notes") || null }); } catch (e) { return err(e, "No se pudo guardar."); }
  back(str(fd, "asset_id"));
  return { ok: true, message: status === "presentado" ? "Trámite presentado." : status === "recibido" ? "Recibido. Sube el documento en «Documentos» y la IA lo añadirá al expediente." : "Guardado." };
}

const Legal = z.object({ legal_name: z.string().trim().min(2, "Escribe la razón social.").max(160), tax_id: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{8,10}$/, "El NIF no parece válido.") });

/** Razón social y NIF de la agencia: figuran como representante en los apoderamientos. */
export async function saveLegalAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("agencia.legal", "/panel/ajustes");
  if (!canManage(m)) return { error: "Solo los administradores pueden cambiar los datos legales." };
  const parsed = Legal.safeParse({ legal_name: str(fd, "legal_name"), tax_id: str(fd, "tax_id").replace(/[\s-]/g, "") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { error } = await createAdminClient().from("agencies").update(parsed.data).eq("id", m.agency.id);
  if (error) return { error: error.message };
  revalidatePath("/panel", "layout");
  return { ok: true, message: "Datos legales guardados." };
}

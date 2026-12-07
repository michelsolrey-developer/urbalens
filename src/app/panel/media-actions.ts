"use server";
import { requireMember } from "@/lib/agency/audit";
import { revalidatePath } from "next/cache";

import { deleteFile, reorderFiles, updateFileMeta } from "@/lib/agency/files";

type Result = { ok?: boolean; error?: string };
const fail = (e: unknown, fallback: string): Result => ({ error: e instanceof Error ? e.message : fallback });
const UUID = /^[0-9a-f-]{36}$/i;

/** Guarda el orden de la galería; la primera foto es la portada. */
export async function reorderMediaAction(assetId: string, ids: string[]): Promise<Result> {
  if (!UUID.test(assetId) || !Array.isArray(ids) || ids.length > 300 || !ids.every((x) => typeof x === "string" && UUID.test(x))) return { error: "Datos no válidos." };
  const m = await requireMember("foto.editar", "/panel");
  try { await reorderFiles(m, assetId, ids); } catch (e) { return fail(e, "No se pudo guardar el orden."); }
  revalidatePath(`/panel/inmuebles/${assetId}`);
  return { ok: true };
}

/** Corrige la estancia y la descripción de una foto. */
export async function updateMediaAction(id: string, room: string | null, description: string | null): Promise<Result> {
  if (!UUID.test(id)) return { error: "Datos no válidos." };
  const m = await requireMember("foto.editar", "/panel");
  try {
    const f = await updateFileMeta(m, id, { room, description });
    revalidatePath(`/panel/inmuebles/${f.asset_id}`);
  } catch (e) { return fail(e, "No se pudo guardar."); }
  return { ok: true };
}

/** Borra un archivo (foto, plano, vídeo o documento subido). */
export async function deleteMediaAction(id: string): Promise<Result> {
  if (!UUID.test(id)) return { error: "Datos no válidos." };
  const m = await requireMember("foto.borrar", "/panel");
  try {
    const f = await deleteFile(m, id);
    revalidatePath(`/panel/inmuebles/${f.asset_id}`);
  } catch (e) { return fail(e, "No se pudo borrar el archivo."); }
  return { ok: true };
}

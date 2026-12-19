import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { describePhoto, DOC_KINDS, readDocumentFile, type FileSource, type DocKind as AiDocKind } from "@/lib/ai/documents";
import { aiReadable, BUCKET, canDeleteFile, categorize, MB, ROOMS, safeName, validateFile, type FileCategory } from "./files-core";
export { canDeleteFile } from "./files-core";
import { assertWritable, logRejection, saveDocument, verifyForAsset, type Membership } from "./service";
import { DOC_LABEL, type DocKind } from "./alerts";

/**
 * Archivos del inmueble. El navegador sube el original directamente al almacén privado con un enlace
 * firmado (la web no recibe el archivo: Vercel limita el tamaño de las peticiones). Después el servidor
 * lo lee con IA si es un documento o una foto. Los originales se conservan siempre.
 */

export type FileRow = { id: string; asset_id: string; category: FileCategory; name: string; mime: string; size: number; path: string; status: string; error: string | null; doc_kind: string | null; document_id: string | null; room: string | null; ai_description: string | null; created_at: string; uploaded_by: string | null };
const COLS = "id, asset_id, category, name, mime, size, path, status, error, doc_kind, document_id, room, ai_description, created_at, uploaded_by";

export async function createUpload(m: Membership, assetId: string, f: { name: string; size: number; mime: string; section: "documentos" | "multimedia" }, linkId: string | null = null, powerId: string | null = null) {
  assertWritable(m.agency);
  const why = validateFile(f);
  if (why) throw new Error(why);
  const category = categorize(f.section, f.mime, f.name);
  const path = `${m.agency.id}/${assetId}/${randomUUID()}-${safeName(f.name)}`;
  const db = createAdminClient();
  // Lo nuevo va al final de la galería: la portada es la primera foto y solo cambia si la persona lo decide.
  const { data: last } = await db.from("agency_files").select("sort_order").eq("agency_id", m.agency.id).eq("asset_id", assetId).order("sort_order", { ascending: false }).limit(1).maybeSingle();
  const sort_order = ((last?.sort_order as number | undefined) ?? 0) + 1;
  const { data: row, error } = await db.from("agency_files").insert({ agency_id: m.agency.id, asset_id: assetId, category, name: f.name.slice(0, 200), mime: f.mime || "application/octet-stream", size: f.size, path, uploaded_by: m.userId, link_id: linkId, power_id: powerId, sort_order }).select("id").single();
  if (error) throw new Error(error.message);
  const { data: up, error: e2 } = await db.storage.from(BUCKET).createSignedUploadUrl(path);
  if (e2 || !up) throw new Error("No se ha podido preparar la subida. Vuelve a intentarlo.");
  return { fileId: row.id as string, path, token: up.token };
}

export async function getFile(m: Membership, id: string): Promise<FileRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient().from("agency_files").select(COLS).eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  return (data as FileRow | null) ?? null;
}

/** Quita un archivo que no se queda en el expediente (almacén y registro). */
async function discard(agencyId: string, file: FileRow) {
  const db = createAdminClient();
  await db.storage.from(BUCKET).remove([file.path]);
  await db.from("agency_files").delete().eq("agency_id", agencyId).eq("id", file.id);
}

async function download(path: string): Promise<Buffer> {
  const { data, error } = await createAdminClient().storage.from(BUCKET).download(path);
  if (error || !data) throw new Error("No encontramos el archivo subido.");
  return Buffer.from(await data.arrayBuffer());
}

type Preview = { data: string; mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif" } | null;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;

/**
 * Tras la subida: lee el documento o describe la foto. «preview» es una copia reducida de la imagen
 * que prepara el navegador (la IA acepta imágenes de hasta unos 5 MB; el original se guarda intacto).
 */
export async function processFile(m: Membership, file: FileRow, opts: { preview?: Preview; hint?: DocKind | null; via?: string | null } = {}) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const at = new Date().toISOString();
  const update = (patch: Record<string, unknown>) => db.from("agency_files").update({ ...patch, updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", file.id);
  const via = opts.via ? ` Enviado por ${opts.via}.` : "";
  const log = (section: string, body: string) => db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: file.asset_id, kind: "sistema", actor: section === "documentacion" ? "ia" : "sistema", section, body: body + via, done_at: at, created_by: m.userId });

  // El archivo tiene que estar en el almacén.
  const folder = file.path.slice(0, file.path.lastIndexOf("/"));
  const { data: listed } = await db.storage.from(BUCKET).list(folder, { search: file.path.slice(file.path.lastIndexOf("/") + 1) });
  if (!listed?.length) { await update({ status: "error", error: "La subida no se completó." }); throw new Error("La subida no se completó. Vuelve a subir el archivo."); }

  try {
    const imageSrc = (): Extract<FileSource, { type: "image" }> | null => {
      if (opts.preview && IMAGE_TYPES.includes(opts.preview.mediaType)) return { type: "image", ...opts.preview };
      return null;
    };

    if (file.category === "documento" && aiReadable(file.mime)) {
      let src: FileSource | null = null;
      if (file.mime === "application/pdf") src = { type: "pdf", data: (await download(file.path)).toString("base64") };
      else {
        src = imageSrc();
        if (!src && IMAGE_TYPES.includes(file.mime as (typeof IMAGE_TYPES)[number]) && file.size <= 4.5 * MB) src = { type: "image", data: (await download(file.path)).toString("base64"), mediaType: file.mime as (typeof IMAGE_TYPES)[number] };
      }
      if (!src) {
        await update({ status: "sin_lectura", error: "Formato de imagen que el lector no puede abrir en este navegador. El original queda guardado; súbelo en JPG o PDF para leerlo." });
        await log("documentacion", `Archivo guardado: ${file.name}.`);
        return { status: "sin_lectura" as const };
      }
      const hint = opts.hint && opts.hint in DOC_KINDS ? (opts.hint as AiDocKind) : null;
      const r = await readDocumentFile(src, hint);
      if (!r.kind || !r.doc) {
        await update({ status: "leido", doc_kind: "otro" });
        await log("documentacion", `Archivo guardado: ${file.name}${r.resumen ? ` (${r.resumen.slice(0, 140)})` : ""}.`);
        return { status: "leido" as const, docKind: "otro" };
      }
      const { data: asset } = await db.from("agency_assets").select("id, property_id, ref_catastral, m2, address, floor, door").eq("agency_id", m.agency.id).eq("id", file.asset_id).single();
      // Antes de aceptarlo: ¿es de este inmueble y está completo?
      const v = await verifyForAsset(asset!, r.doc);
      if (v.status === "invalido") {
        // No es de este inmueble o está incompleto: no se queda en el expediente (ni en el almacén).
        // Solo queda la línea de actividad con el motivo.
        await logRejection(m, file.asset_id, r.kind as DocKind, v.reasons, file.name);
        await discard(m.agency.id, file);
        return { status: "rechazado" as const, docKind: r.kind, label: DOC_LABEL[r.kind as DocKind], reasons: v.reasons, discarded: true };
      }
      const saved = await saveDocument(m, asset!, r.kind as DocKind, r.doc, { fileId: file.id, review: v.status === "dudoso" ? v.reasons[0] : null });
      await update({ status: "leido", doc_kind: r.kind, document_id: saved.id, error: null });
      return { status: "leido" as const, docKind: r.kind, label: DOC_LABEL[r.kind as DocKind], needsReview: saved.needsReview };
    }

    if (file.category === "foto") {
      const src = imageSrc();
      if (!src) { await update({ status: "sin_lectura" }); await log("multimedia", `Foto guardada: ${file.name}.`); return { status: "sin_lectura" as const }; }
      const p = await describePhoto(src);
      await update({ status: "leido", room: p.room, ai_description: p.description, error: null });
      await log("multimedia", `Foto descrita por la IA (${p.room}): ${file.name}.`);
      return { status: "leido" as const, room: p.room, isDocument: p.isDocument };
    }

    await update({ status: "sin_lectura" });
    await log("multimedia", `${file.category === "video" ? "Vídeo" : file.category === "plano" ? "Plano" : "Archivo"} guardado: ${file.name}.`);
    return { status: "sin_lectura" as const };
  } catch (e) {
    const msg = e instanceof Error ? e.message : "No se ha podido leer el archivo.";
    await update({ status: "error", error: msg });
    throw new Error(`${file.name}: ${msg} El original queda guardado.`);
  }
}

/** Archivos del inmueble con enlaces firmados (1 hora) para verlos o descargarlos. */
export async function listFiles(agencyId: string, assetId: string) {
  const db = createAdminClient();
  const { data } = await db.from("agency_files").select(COLS).eq("agency_id", agencyId).eq("asset_id", assetId).neq("status", "pendiente").order("sort_order").order("created_at");
  const rows = (data ?? []) as FileRow[];
  if (!rows.length) return [];
  const { data: urls } = await db.storage.from(BUCKET).createSignedUrls(rows.map((r) => r.path), 3600);
  const byPath = new Map((urls ?? []).map((u) => [u.path, u.signedUrl]));
  return rows.map((r) => ({ ...r, url: byPath.get(r.path) ?? null }));
}

/** Lo que el agente de anuncios sabe de las fotos, los planos y los vídeos del inmueble. */
export async function mediaForListing(agencyId: string, assetId: string) {
  const { data } = await createAdminClient().from("agency_files").select("category, room, ai_description").eq("agency_id", agencyId).eq("asset_id", assetId).in("category", ["foto", "plano", "video"]).neq("status", "pendiente").order("sort_order").order("created_at").limit(40);
  const rows = data ?? [];
  return {
    fotos: rows.filter((r) => r.category === "foto" && r.ai_description).slice(0, 20).map((r) => ({ estancia: r.room, descripcion: r.ai_description })),
    total_fotos: rows.filter((r) => r.category === "foto").length,
    planos: rows.filter((r) => r.category === "plano").length,
    videos: rows.filter((r) => r.category === "video").length,
  };
}

/* ------------------------------ Galería: orden, edición y borrado ------------------------------ */

/** Nuevo orden de la galería del inmueble (la primera foto es la portada). Ignora ids ajenos. */
export async function reorderFiles(m: Membership, assetId: string, ids: string[]) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const { data } = await db.from("agency_files").select("id").eq("agency_id", m.agency.id).eq("asset_id", assetId).in("id", ids);
  const mine = new Set((data ?? []).map((r) => r.id as string));
  const order = ids.filter((id) => mine.has(id));
  await Promise.all(order.map((id, i) => db.from("agency_files").update({ sort_order: i + 1, updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", id)));
  return order.length;
}

/** Corrige la estancia o la descripción que propuso la IA. */
export async function updateFileMeta(m: Membership, id: string, meta: { room: string | null; description: string | null }) {
  assertWritable(m.agency);
  const file = await getFile(m, id);
  if (!file) throw new Error("Archivo no encontrado.");
  const room = meta.room && (ROOMS as readonly string[]).includes(meta.room) ? meta.room : null;
  const description = meta.description?.trim().slice(0, 400) || null;
  await createAdminClient().from("agency_files").update({ room, ai_description: description, updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", id);
  return { ...file, room, ai_description: description };
}

/** Borra el archivo del almacén y del expediente. Lo extraído de un documento («Documentos leídos») se conserva. */
export async function deleteFile(m: Membership, id: string) {
  assertWritable(m.agency);
  const file = await getFile(m, id);
  if (!file) throw new Error("Archivo no encontrado.");
  if (!canDeleteFile(m, file)) throw new Error("Solo los administradores o quien subió el archivo pueden borrarlo.");
  const db = createAdminClient();
  const { error } = await db.storage.from(BUCKET).remove([file.path]);
  if (error) throw new Error("No se ha podido borrar el archivo. Vuelve a intentarlo.");
  await db.from("agency_files").delete().eq("agency_id", m.agency.id).eq("id", id);
  await db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: file.asset_id, kind: "sistema", actor: "persona", section: file.category === "documento" ? "documentacion" : "multimedia", body: `Archivo borrado: ${file.name}.`, done_at: new Date().toISOString(), created_by: m.userId });
  return file;
}

/**
 * Borra un inmueble y todos sus archivos del almacén. La base de datos borra en cascada las filas
 * (archivos, documentos, contratos…), pero los archivos del almacén hay que quitarlos aparte: si no,
 * fotos y documentos con datos personales se quedarían guardados sin expediente.
 */
export async function deleteAssetWithFiles(agencyId: string, assetId: string) {
  const db = createAdminClient();
  const { data: asset } = await db.from("agency_assets").select("id").eq("id", assetId).eq("agency_id", agencyId).maybeSingle();
  if (!asset) return false;
  const { data: files } = await db.from("agency_files").select("path").eq("agency_id", agencyId).eq("asset_id", assetId);
  const paths = (files ?? []).map((f) => f.path as string);
  for (let i = 0; i < paths.length; i += 100) {
    const { error } = await db.storage.from(BUCKET).remove(paths.slice(i, i + 100));
    if (error) throw new Error("No se han podido borrar los archivos del inmueble. Vuelve a intentarlo.");
  }
  await db.from("agency_assets").delete().eq("id", assetId).eq("agency_id", agencyId);
  return true;
}

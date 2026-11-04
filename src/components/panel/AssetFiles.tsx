"use client";
import { useRef, useState } from "react";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { createClient } from "@/lib/supabase/client";
import { BUCKET, MAX_FILE, MAX_VIDEO, MB, validateFile } from "@/lib/agency/files-core";

type Item = { key: string; name: string; state: "subiendo" | "leyendo" | "ok" | "error"; text: string };

/** Copia reducida de una imagen (máx. 1600 px, JPEG) para que la IA la lea; el original se sube intacto. */
async function preview(file: File): Promise<{ data: string; mediaType: "image/jpeg" } | null> {
  if (!file.type.startsWith("image/")) return null;
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    const url = c.toDataURL("image/jpeg", 0.85);
    return { data: url.slice(url.indexOf(",") + 1), mediaType: "image/jpeg" };
  } catch {
    return null; // p. ej. HEIC en navegadores que no lo abren: se guarda igual
  }
}

async function json<T>(res: Response): Promise<T> {
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error ?? "Algo ha fallado.");
  return j as T;
}

export type UploadResult = { fileId: string; status: string; label?: string; docKind?: string; needsReview?: boolean; room?: string; isDocument?: boolean; reasons?: string[] };

/**
 * Sube un archivo al expediente y lo procesa (la IA lee el documento o describe la foto).
 * La usan el subidor del expediente y el agente de IA del chat.
 */
export async function uploadAssetFile(file: File, opts: { createUrl: string; processUrl: (id: string) => string; section: "documentos" | "multimedia"; onStage?: (stage: "subiendo" | "leyendo") => void }): Promise<UploadResult> {
  const mime = file.type || "application/octet-stream";
  const why = validateFile({ name: file.name, size: file.size, mime });
  if (why) throw new Error(why);
  opts.onStage?.("subiendo");
  const up = await json<{ fileId: string; path: string; token: string }>(await fetch(opts.createUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: file.name, size: file.size, mime, section: opts.section }) }));
  const { error } = await createClient().storage.from(BUCKET).uploadToSignedUrl(up.path, up.token, file, { contentType: mime });
  if (error) throw new Error(/size|large|exceed/i.test(error.message) ? "El archivo supera el límite de subida del almacén." : "No se ha podido subir el archivo.");
  opts.onStage?.("leyendo");
  const r = await json<Omit<UploadResult, "fileId">>(await fetch(opts.processUrl(up.fileId), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ preview: await preview(file) }) }));
  return { fileId: up.fileId, ...r };
}

/**
 * Subida de archivos del inmueble. «documentos»: PDF, fotos de documentos, Word, Excel…; la IA lee los PDF
 * e imágenes y detecta qué documento es. «multimedia»: fotos, planos y vídeos; la IA describe las fotos
 * para el agente de anuncios.
 */
export function FileUploader({ assetId, section, token, compact, base }: { assetId?: string; section: "documentos" | "multimedia"; token?: string; compact?: boolean; base?: string }) {
  // Con «token» sube por el enlace del propietario o del administrador (sin cuenta).
  const root = base ?? (token ? `/api/subir/${token}` : null);
  const createUrl = root ?? `/api/panel/inmuebles/${assetId}/archivos`;
  const processUrl = (id: string) => (root ? `${root}/${id}` : `/api/panel/archivos/${id}`);
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const input = useRef<HTMLInputElement>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [over, setOver] = useState(false);
  const set = (key: string, patch: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  async function one(file: File) {
    const key = `${file.name}-${file.size}-${Math.random()}`;
    setItems((xs) => [...xs, { key, name: file.name, state: "subiendo", text: t("Subiendo…", "Uploading…") }]);
    try {
      const r = await uploadAssetFile(file, { createUrl, processUrl, section, onStage: (st) => { if (st === "leyendo") set(key, { state: "leyendo", text: section === "documentos" ? t("Leyendo con IA…", "Reading with AI…") : file.type.startsWith("image/") ? t("Describiendo la foto…", "Describing the photo…") : t("Guardando…", "Saving…") }); } });
      if (r.status === "rechazado") { set(key, { state: "error", text: `${t("No guardado: no es de este inmueble o está incompleto", "Not saved: not this property's, or incomplete")}${r.label ? ` (${tr(r.label, lang)})` : ""}. ${(r.reasons ?? []).map((x) => tr(x, lang)).join(" ")}` }); return; }
      const text = r.label ? `${t("Leído", "Read")}: ${tr(r.label, lang)}${r.needsReview ? t(" · pendiente de revisar", " · awaiting review") : ""}`
        : r.docKind === "otro" ? t("Guardado (documento no reconocido por el lector)", "Saved (document not recognised by the reader)")
        : r.room ? `${t("Foto", "Photo")}: ${r.room}${r.isDocument ? t(" · parece un documento: súbelo en Documentos para leerlo", " · looks like a document: upload it under Documents to read it") : ""}`
        : t("Guardado", "Saved");
      set(key, { state: "ok", text });
    } catch (e) {
      set(key, { state: "error", text: e instanceof Error ? tr(e.message, lang) : "Error" });
    }
  }

  async function handle(files: FileList | File[]) {
    const list = [...files];
    for (let i = 0; i < list.length; i += 3) await Promise.all(list.slice(i, i + 3).map(one)); // de tres en tres
    router.refresh();
  }

  return (
    <div className="up">
      <button type="button" className={`up-drop${over ? " over" : ""}`} onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); if (e.dataTransfer.files.length) handle(e.dataTransfer.files); }}>
        <b>{compact ? t("Pulsa para elegir los documentos o una foto", "Tap to choose the documents or a photo") : section === "documentos" ? t("Arrastra aquí los documentos o pulsa para elegirlos", "Drag the documents here or click to choose them") : t("Arrastra aquí fotos, planos o vídeos", "Drag photos, floor plans or videos here")}</b>
        <span>{compact ? t(`PDF o fotos del documento, hasta ${MAX_FILE / MB} MB por archivo. Puedes subir varios a la vez.`, `PDF or photos of the document, up to ${MAX_FILE / MB} MB per file. You can upload several at once.`) : section === "documentos" ? t(`PDF, fotos del documento, Word, Excel… hasta ${MAX_FILE / MB} MB por archivo. La IA lee los PDF y las imágenes y detecta qué documento es.`, `PDF, photos of the document, Word, Excel… up to ${MAX_FILE / MB} MB per file. The AI reads PDFs and images and detects which document it is.`) : t(`Fotos y planos hasta ${MAX_FILE / MB} MB; vídeos hasta ${MAX_VIDEO / MB} MB. La IA describe las fotos para el anuncio.`, `Photos and floor plans up to ${MAX_FILE / MB} MB; videos up to ${MAX_VIDEO / MB} MB. The AI describes the photos for the listing.`)}</span>
      </button>
      <input ref={input} type="file" multiple hidden accept={section === "multimedia" ? "image/*,video/*,application/pdf" : undefined} onChange={(e) => { if (e.target.files?.length) handle(e.target.files); e.target.value = ""; }} />
      {!!items.length && <ul className="up-list">{items.map((x) => <li key={x.key} className={x.state}><span className="up-name">{x.name}</span><span className="up-state">{x.state === "subiendo" || x.state === "leyendo" ? <i className="up-spin" /> : null}{x.text}</span></li>)}</ul>}
    </div>
  );
}

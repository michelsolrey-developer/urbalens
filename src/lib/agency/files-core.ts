/* Reglas de los archivos del inmueble (puras: tienen tests). */

export type FileCategory = "documento" | "foto" | "plano" | "video" | "otro";
export const MB = 1024 * 1024;
/** Plan gratuito de Supabase: 50 MB por archivo como máximo. Con el plan Pro se puede subir (y cambiar aquí y en el almacén). */
export const MAX_VIDEO = 50 * MB;
export const MAX_FILE = 20 * MB;
export const BUCKET = "agency-files";

const BLOCKED = /\.(exe|bat|cmd|com|msi|scr|ps1|sh|app|dmg|jar|js|mjs|vbs|dll)$/i;

/** Límite de tamaño por archivo: 50 MB los vídeos, 20 MB el resto. */
export function sizeLimit(mime: string): number {
  return mime.startsWith("video/") ? MAX_VIDEO : MAX_FILE;
}

/** Comprueba el archivo antes de subirlo. Devuelve el motivo si no se puede. */
export function validateFile(f: { name: string; size: number; mime: string }): string | null {
  if (!f.name || f.size <= 0) return "El archivo está vacío.";
  if (BLOCKED.test(f.name)) return `«${f.name}» es un tipo de archivo que no se puede subir.`;
  const max = sizeLimit(f.mime || "");
  if (f.size > max) return `«${f.name}» ocupa ${(f.size / MB).toFixed(1)} MB: el máximo es ${max / MB} MB${f.mime.startsWith("video/") ? " por vídeo" : " por archivo"}.`;
  return null;
}

/** Categoría por defecto según la sección donde se sube y el tipo de archivo. */
export function categorize(section: "documentos" | "multimedia", mime: string, name: string): FileCategory {
  if (mime.startsWith("video/")) return "video";
  if (section === "documentos") return "documento";
  if (/plano|plan[ol]?|floor/i.test(name)) return "plano";
  if (mime.startsWith("image/")) return "foto";
  if (mime === "application/pdf") return "plano";
  return "otro";
}

/** ¿Lo puede leer la IA? PDF e imágenes (también fotos de documentos). */
export const aiReadable = (mime: string) => mime === "application/pdf" || /^image\/(jpeg|png|webp|gif|heic|heif)$/.test(mime);

/** Nombre seguro para la ruta del almacén (sin acentos, espacios ni caracteres raros). */
export function safeName(name: string): string {
  const base = name.normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/[^a-zA-Z0-9._-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  return (base || "archivo").slice(-80);
}

/** Estancias que puede tener una foto (las mismas que propone la IA). */
export const ROOMS = ["salón", "cocina", "dormitorio", "baño", "terraza", "balcón", "fachada", "vistas", "zona común", "plano", "documento", "otra"] as const;

/** Mueve un elemento de la lista a otra posición (para reordenar la galería). */
export function moveItem<T>(list: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || from >= list.length) return list;
  const out = [...list];
  const [x] = out.splice(from, 1);
  out.splice(Math.max(0, Math.min(out.length, to)), 0, x);
  return out;
}

/** Borrar un archivo: los administradores, cualquiera; el resto, solo los que ha subido. */
export const canDeleteFile = (m: { role: string; userId: string }, f: { uploaded_by: string | null }) =>
  m.role === "owner" || m.role === "admin" || (!!f.uploaded_by && f.uploaded_by === m.userId);

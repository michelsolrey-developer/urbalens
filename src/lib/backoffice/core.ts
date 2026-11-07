/* Backoffice: reglas puras (tienen tests). */
import { createHash } from "node:crypto";

/** Correos con acceso al backoffice, de la variable BACKOFFICE_EMAILS (separados por comas). */
export function backofficeEmails(raw: string | undefined): string[] {
  return (raw ?? "").split(/[,\s;]+/).map((x) => x.trim().toLowerCase()).filter((x) => x.includes("@"));
}
export const isBackofficeEmail = (email: string | null | undefined, raw: string | undefined) =>
  !!email && backofficeEmails(raw).includes(email.trim().toLowerCase());

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/**
 * Sección de una ruta del panel, sin idioma, parámetros ni identificadores:
 * «/en/panel/inmuebles/1b2c…?x=1» → «/panel/inmuebles/[id]». Fuera del panel → null.
 */
export function sectionOf(path: string): string | null {
  let p = path.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  if (p === "/en") p = "/"; else if (p.startsWith("/en/")) p = p.slice(3);
  if (p !== "/panel" && !p.startsWith("/panel/")) return null;
  p = p.replace(UUID, "[id]").replace(/\/[A-Za-z0-9_-]{24,}(?=\/|$)/g, "/[token]").replace(/\/\d+(?=\/|$)/g, "/[n]");
  return p.slice(0, 120);
}

/** Mensaje sin lo que cambia de una vez a otra (identificadores, números, URLs), para agrupar. */
export function normalizeMessage(message: string): string {
  return message
    .replace(UUID, "<id>")
    .replace(/https?:\/\/\S+/g, "<url>")
    .replace(/\b[0-9a-f]{16,}\b/gi, "<hex>")
    .replace(/\d+/g, "N")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 300);
}

/** Huella de un error: mismo origen, mensaje normalizado y sección → mismo grupo. */
export function fingerprint(source: string, message: string, path: string | null): string {
  const where = path ? sectionOf(path) ?? path.split(/[?#]/)[0].replace(UUID, "[id]") : "";
  return createHash("sha1").update(`${source}|${normalizeMessage(message)}|${where}`).digest("hex").slice(0, 20);
}

/** Errores del navegador que no son nuestros (extensiones, avisos benignos). */
export function ignorableClientError(message: string, source?: string | null): boolean {
  if (/ResizeObserver loop|Script error\.?$|Non-Error promise rejection|AbortError|Load failed|NEXT_REDIRECT/i.test(message)) return true;
  if (source && /^(chrome|moz|safari|webkit)-extension:/.test(source)) return true;
  return false;
}

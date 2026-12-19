import { createHash, timingSafeEqual } from "node:crypto";

/** Compara dos secretos en tiempo constante (no revela por el tiempo de respuesta cuántos caracteres coinciden). */
export function safeEqual(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

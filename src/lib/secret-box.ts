import "server-only";
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { env } from "@/lib/env";

/**
 * Cifrado de datos sensibles guardados en la base de datos (p. ej. las claves de API que las agencias
 * pegan de cada portal). AES-256-GCM con una clave derivada (HKDF) del secreto del servidor, que vive
 * solo en las variables de entorno de Vercel: en la base de datos solo queda el texto cifrado.
 */
export type Sealed = { v: 1; iv: string; tag: string; data: string };

const key = (purpose: string) => Buffer.from(hkdfSync("sha256", env.supabaseSecretKey(), "urbalens", `secret-box:${purpose}`, 32));

export function seal(value: unknown, purpose: string): Sealed {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", key(purpose), iv);
  const data = Buffer.concat([c.update(JSON.stringify(value), "utf8"), c.final()]);
  return { v: 1, iv: iv.toString("base64"), tag: c.getAuthTag().toString("base64"), data: data.toString("base64") };
}

export function open<T>(sealed: unknown, purpose: string): T | null {
  const s = sealed as Partial<Sealed> | null;
  if (!s || s.v !== 1 || !s.iv || !s.tag || !s.data) return null;
  try {
    const d = createDecipheriv("aes-256-gcm", key(purpose), Buffer.from(s.iv, "base64"));
    d.setAuthTag(Buffer.from(s.tag, "base64"));
    return JSON.parse(Buffer.concat([d.update(Buffer.from(s.data, "base64")), d.final()]).toString("utf8")) as T;
  } catch {
    return null;
  }
}

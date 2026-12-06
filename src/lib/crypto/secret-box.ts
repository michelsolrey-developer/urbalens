/**
 * Cifrado de secretos guardados en la base de datos (tokens de refresco de Google, en el futuro de Microsoft).
 * AES-256-GCM con una clave de 32 bytes en base64 (variable CONNECTIONS_KEY, solo en Vercel).
 * Formato: «v1.<iv>.<etiqueta>.<cifrado>» en base64url. Si la base de datos se filtra, los tokens no sirven sin la clave.
 */
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from "node:crypto";

const keyFrom = (b64: string) => {
  const k = Buffer.from(b64, "base64");
  if (k.length !== 32) throw new Error("CONNECTIONS_KEY debe ser una clave de 32 bytes en base64.");
  return k;
};

export function seal(plain: string, keyB64: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", keyFrom(keyB64), iv);
  const ct = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return ["v1", iv.toString("base64url"), c.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
}

export function open(sealed: string, keyB64: string): string {
  const [v, iv, tag, ct] = sealed.split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Secreto con formato desconocido.");
  const d = createDecipheriv("aes-256-gcm", keyFrom(keyB64), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
}

/** Firma corta (HMAC-SHA256) para datos que viajan por el navegador, como el «state» de OAuth. */
export function sign(data: string, keyB64: string): string {
  return createHmac("sha256", keyFrom(keyB64)).update(data).digest("base64url");
}
export function verify(data: string, mac: string, keyB64: string): boolean {
  const a = Buffer.from(sign(data, keyB64)), b = Buffer.from(mac);
  return a.length === b.length && timingSafeEqual(a, b);
}

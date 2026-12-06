/**
 * OAuth de Google para leer el correo de la agencia. Partes puras (sin red): se prueban en oauth.test.ts.
 * Urbalens nunca ve la contraseña: la agencia autoriza en Google y puede revocarlo cuando quiera.
 */
import { sign, verify } from "@/lib/crypto/secret-box";

/** Leer el correo y enviar las respuestas que la agencia aprueba (o marca como automáticas). Nada de borrar ni mover. */
export const GMAIL_SEND = "https://www.googleapis.com/auth/gmail.send";
export const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/gmail.readonly", GMAIL_SEND];

export function googleAuthUrl(o: { clientId: string; redirectUri: string; state: string; loginHint?: string | null }) {
  const p = new URLSearchParams({
    client_id: o.clientId, redirect_uri: o.redirectUri, response_type: "code", scope: GOOGLE_SCOPES.join(" "),
    access_type: "offline", prompt: "consent", include_granted_scopes: "true", state: o.state,
  });
  if (o.loginHint) p.set("login_hint", o.loginHint);
  return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
}

/** «state» firmado: agencia, usuario y caducidad (10 min). Evita que alguien conecte un correo a otra agencia. */
export function makeState(agencyId: string, userId: string, keyB64: string, now = Date.now()) {
  const data = `${agencyId}|${userId}|${now + 10 * 60_000}`;
  return `${Buffer.from(data).toString("base64url")}.${sign(data, keyB64)}`;
}
export function readState(state: string | null, keyB64: string, now = Date.now()): { agencyId: string; userId: string } | null {
  if (!state) return null;
  const [b, mac] = state.split(".");
  if (!b || !mac) return null;
  const data = Buffer.from(b, "base64url").toString("utf8");
  if (!verify(data, mac, keyB64)) return null;
  const [agencyId, userId, exp] = data.split("|");
  if (!agencyId || !userId || !(Number(exp) > now)) return null;
  return { agencyId, userId };
}

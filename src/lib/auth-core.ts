/* Reglas del acceso (puras: tienen tests). */

export const MIN_PASSWORD = 10;

type Msg = { es: string; en: string };

/** ¿Qué le falta a esta contraseña? null si vale. */
export function passwordProblem(pw: string): Msg | null {
  if (pw.length < MIN_PASSWORD) return { es: `La contraseña debe tener al menos ${MIN_PASSWORD} caracteres.`, en: `The password must be at least ${MIN_PASSWORD} characters long.` };
  if (pw.length > 72) return { es: "La contraseña puede tener como mucho 72 caracteres.", en: "The password can be at most 72 characters long." };
  if (/^\s|\s$/.test(pw)) return { es: "Quita los espacios del principio o del final de la contraseña.", en: "Remove the spaces at the start or end of the password." };
  return null;
}

/** Traduce los errores de Supabase Auth a un texto que dice qué hacer. */
export function authErrorText(raw: string | null | undefined): Msg {
  const m = (raw ?? "").toLowerCase();
  if (m.includes("invalid login credentials")) return {
    es: "El email o la contraseña no son correctos. Si nunca has puesto contraseña, entra con un enlace por email o pulsa «¿Has olvidado la contraseña?».",
    en: "The email or password is incorrect. If you've never set a password, log in with an email link or tap “Forgot your password?”.",
  };
  if (m.includes("email not confirmed")) return { es: "Falta confirmar tu email. Abre el enlace que te enviamos al crear la cuenta o pide otro.", en: "Your email isn't confirmed yet. Open the link we sent when you signed up, or ask for another one." };
  if (m.includes("already registered") || m.includes("already been registered")) return { es: "Ya hay una cuenta con este email. Entra con tu contraseña o recupérala.", en: "There's already an account with this email. Log in with your password or reset it." };
  if (m.includes("should be different")) return { es: "La nueva contraseña tiene que ser distinta de la anterior.", en: "The new password must be different from the old one." };
  if (m.includes("password should be") || m.includes("weak password") || m.includes("password is known")) return { es: `Elige una contraseña más segura, de al menos ${MIN_PASSWORD} caracteres y que no uses en otros sitios.`, en: `Choose a stronger password, at least ${MIN_PASSWORD} characters long, that you don't use elsewhere.` };
  if (m.includes("security purposes") || m.includes("rate limit") || m.includes("too many")) return { es: "Has pedido varios enlaces seguidos. Espera un minuto y vuelve a intentarlo.", en: "You've requested several links in a row. Wait a minute and try again." };
  if (m.includes("signups not allowed") || m.includes("signup is disabled")) return { es: "Ahora mismo no se pueden crear cuentas nuevas. Escríbenos y te damos acceso.", en: "New accounts can't be created right now. Contact us and we'll give you access." };
  if (m.includes("invalid email") || m.includes("unable to validate email")) return { es: "Revisa el email: parece que no está bien escrito.", en: "Check the email address: it doesn't look right." };
  if (m.includes("fetch") || m.includes("network")) return { es: "No hay conexión. Comprueba internet y vuelve a intentarlo.", en: "No connection. Check your internet and try again." };
  return { es: "No se ha podido completar. Vuelve a intentarlo en unos segundos.", en: "That didn't work. Try again in a few seconds." };
}

/** Avisos de la página de acceso cuando un enlace no ha servido (?error=…). */
export const LINK_ERRORS: Record<string, Msg> = {
  navegador: {
    es: "El enlace se abrió en otro navegador distinto del que lo pidió, y por seguridad no sirve. Pide uno nuevo y ábrelo en este mismo navegador, o entra con tu contraseña.",
    en: "The link was opened in a different browser from the one that requested it, so for security it can't be used. Request a new one and open it in this same browser, or log in with your password.",
  },
  enlace: {
    es: "El enlace ha caducado o ya se usó. Pide uno nuevo o entra con tu contraseña.",
    en: "The link has expired or was already used. Request a new one or log in with your password.",
  },
};

export type OtpKind = "magiclink" | "signup" | "recovery" | "email" | "invite" | "email_change";
const OTP_KINDS: readonly OtpKind[] = ["magiclink", "signup", "recovery", "email", "invite", "email_change"];
export const otpKind = (v: string | null): OtpKind | null => (v && (OTP_KINDS as readonly string[]).includes(v) ? (v as OtpKind) : null);

/** Ruta interna segura a la que volver (nunca a otro dominio). */
export const safeNext = (v: string | null | undefined, fallback: string): string => (v && v.startsWith("/") && !v.startsWith("//") && !v.includes("\\") ? v : fallback);

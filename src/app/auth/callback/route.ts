import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { claimAccountType } from "@/lib/accounts";
import { landingFor, type AccountType } from "@/lib/accounts-core";
import { otpKind } from "@/lib/auth-core";
import { localize } from "@/i18n/core";
import { getLang } from "@/i18n/server";

/**
 * Vuelta al sitio tras entrar: enlace por email, contraseña o (más adelante) Google.
 * - token_hash + type: enlace verificado en el servidor; funciona en cualquier navegador (plantilla de correo nueva).
 * - code: intercambio PKCE; solo funciona en el navegador que pidió el enlace (plantilla por defecto).
 * - sin nada: ya hay sesión (p. ej. tras entrar con contraseña) y solo falta fijar el tipo de cuenta y llevar a su sitio.
 * La primera vez fija el tipo de cuenta según la pestaña desde la que se entró.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const q = url.searchParams;
  const tipo: AccountType = q.get("tipo") === "agencia" ? "agencia" : "particular";
  const supabase = await createClient();
  const lang = await getLang(); // el de la cookie: el enlace llega desde el correo, sin página de origen

  let failed: "navegador" | "enlace" | null = null;
  const tokenHash = q.get("token_hash");
  const kind = otpKind(q.get("type"));
  const code = q.get("code");
  if (tokenHash && kind) {
    const { error } = await supabase.auth.verifyOtp({ type: kind, token_hash: tokenHash });
    if (error) failed = "enlace";
  } else if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) failed = /verifier/i.test(error.message) ? "navegador" : "enlace";
  } else if (q.get("error_code") || q.get("error")) {
    failed = "enlace"; // Supabase devuelve aquí los enlaces caducados (?error=access_denied&error_code=otp_expired)
  }

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    const back = new URLSearchParams({ tipo, ...(failed ? { error: failed } : {}) });
    return NextResponse.redirect(new URL(localize(`/login?${back}`, lang), url.origin));
  }
  const type = await claimAccountType(user.id, tipo);
  const landing = landingFor(type, q.get("next"));
  // Enlace para cambiar la contraseña: primero se elige la nueva, luego a su sitio.
  if (kind === "recovery" || q.get("paso") === "clave") {
    return NextResponse.redirect(new URL(localize(`/clave?next=${encodeURIComponent(landing)}`, lang), url.origin));
  }
  return NextResponse.redirect(new URL(localize(landing, lang), url.origin));
}

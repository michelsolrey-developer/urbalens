import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { claimAccountType } from "@/lib/accounts";
import { landingFor, type AccountType } from "@/lib/accounts-core";
import { localize } from "@/i18n/core";
import { getLang } from "@/i18n/server";

/**
 * Destino del enlace mágico de Supabase. La primera vez fija el tipo de cuenta según la pestaña
 * desde la que se entró; después lleva a cada tipo a su sitio.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const next = url.searchParams.get("next");
  const tipo: AccountType = url.searchParams.get("tipo") === "agencia" ? "agencia" : "particular";
  const supabase = await createClient();
  if (code) await supabase.auth.exchangeCodeForSession(code);
  const { data: { user } } = await supabase.auth.getUser();
  const lang = await getLang(); // el de la cookie: el enlace llega desde el correo, sin página de origen
  if (!user) return NextResponse.redirect(new URL(localize("/login", lang), url.origin));
  const type = await claimAccountType(user.id, tipo);
  return NextResponse.redirect(new URL(localize(landingFor(type, next), lang), url.origin));
}

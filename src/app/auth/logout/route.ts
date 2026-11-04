import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { localize } from "@/i18n/core";
import { getLang } from "@/i18n/server";

/** Cierra la sesión y vuelve a la portada. */
export async function POST(req: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL(localize("/", await getLang()), req.url), { status: 303 });
}

import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getLang, lredirect } from "@/i18n/server";
import { safeNext } from "@/lib/auth-core";
import { NewPasswordForm } from "./NewPasswordForm";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "New password" : "Nueva contraseña", robots: { index: false } };
}

/** Elegir contraseña nueva: se llega con el enlace de «¿Has olvidado la contraseña?» (ya con sesión). */
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const { data: { user } } = await (await createClient()).auth.getUser();
  if (!user) return lredirect("/login?error=enlace");
  return (
    <div className="wrap login-page">
      <NewPasswordForm email={user.email ?? ""} next={safeNext(next, "/")} />
    </div>
  );
}

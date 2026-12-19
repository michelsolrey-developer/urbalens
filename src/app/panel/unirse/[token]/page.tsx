import type { Metadata } from "next";
import { isRole, ROLE_LABEL } from "@/lib/agency/roles-core";
import Link from "@/i18n/Link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/agency/service";
import { acceptInviteAction } from "../../actions";
import { getLang, getT } from "@/i18n/server";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Join the agency" : "Unirse a la agencia", robots: { index: false } };
}

const UUID = /^[0-9a-f-]{36}$/i;

export default async function JoinPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const { error } = await searchParams;
  // aislado: búsqueda por token aleatorio de invitación; la invitación decide la agencia
  const { data: inv } = await createAdminClient().from("agency_invites").select("email, role, accepted_at, agencies(name)").eq("token", token).maybeSingle();
  if (!inv) notFound();
  const agency = (Array.isArray(inv.agencies) ? inv.agencies[0] : inv.agencies) as { name: string } | null;
  const user = await currentUser();
  const t = await getT();
  const lang = await getLang();
  return (
    <div className="wrap" style={{ maxWidth: 640, paddingBlock: "48px" }}>
      <div className="card stack" style={{ padding: 24 }}>
        <div className="eyebrow">{t("Invitación", "Invitation")}</div>
        <h1 style={{ fontFamily: "var(--f-display)", margin: 0 }}>{t("Únete a", "Join")} {agency?.name ?? t("la agencia", "the agency")} {t("en Urbalens", "on Urbalens")}</h1>
        <p style={{ margin: 0 }}>{t("La invitación es para", "The invitation is for")} <b>{inv.email}</b> {t("como", "as")} «{isRole(inv.role) ? t(...ROLE_LABEL[inv.role]) : inv.role}».</p>
        {inv.accepted_at ? <p>{t("Ya está aceptada.", "It has already been accepted.")} <Link href="/panel">{t("Ir al panel", "Go to the dashboard")}</Link></p>
          : !user ? <p><Link className="btn acc" href={`/login?tipo=agencia&next=/panel/unirse/${token}`}>{t("Entrar con", "Log in with")} {inv.email}</Link></p>
          : <form action={acceptInviteAction}><input type="hidden" name="token" value={token} /><button className="btn acc" type="submit">{t("Aceptar invitación", "Accept invitation")}</button>{user.email?.toLowerCase() !== inv.email.toLowerCase() && <p className="muted t-13">{t("Has entrado como", "You are logged in as")} {user.email}. {t("Si no coincide, sal y entra con", "If that doesn't match, log out and log in with")} {inv.email}.</p>}</form>}
        {error && <p className="error" role="alert">{tr(error, lang)}</p>}
      </div>
    </div>
  );
}

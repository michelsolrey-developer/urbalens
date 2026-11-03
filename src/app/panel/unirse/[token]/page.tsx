import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/agency/service";
import { acceptInviteAction } from "../../actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Unirse a la agencia", robots: { index: false } };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function JoinPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ error?: string }> }) {
  const { token } = await params;
  if (!UUID.test(token)) notFound();
  const { error } = await searchParams;
  const { data: inv } = await createAdminClient().from("agency_invites").select("email, role, accepted_at, agencies(name)").eq("token", token).maybeSingle();
  if (!inv) notFound();
  const agency = (Array.isArray(inv.agencies) ? inv.agencies[0] : inv.agencies) as { name: string } | null;
  const user = await currentUser();
  return (
    <div className="wrap" style={{ maxWidth: 640, paddingBlock: "48px" }}>
      <div className="card stack" style={{ padding: 24 }}>
        <div className="eyebrow">Invitación</div>
        <h1 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Únete a {agency?.name ?? "la agencia"} en Urbalens</h1>
        <p style={{ margin: 0 }}>La invitación es para <b>{inv.email}</b> como {inv.role === "admin" ? "administrador" : "agente"}.</p>
        {inv.accepted_at ? <p>Ya está aceptada. <Link href="/panel">Ir al panel</Link></p>
          : !user ? <p><Link className="btn acc" href={`/login?tipo=agencia&next=/panel/unirse/${token}`}>Entrar con {inv.email}</Link></p>
          : <form action={acceptInviteAction}><input type="hidden" name="token" value={token} /><button className="btn acc" type="submit">Aceptar invitación</button>{user.email?.toLowerCase() !== inv.email.toLowerCase() && <p className="muted" style={{ fontSize: 13 }}>Has entrado como {user.email}. Si no coincide, sal y entra con {inv.email}.</p>}</form>}
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>
  );
}

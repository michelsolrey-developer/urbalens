import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { InviteForm } from "@/components/panel/Forms";
import { removeMemberAction } from "@/app/panel/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Equipo", robots: { index: false } };

const ROLE: Record<string, string> = { owner: "Propietario", admin: "Administrador", agent: "Agente" };

export default async function TeamPage() {
  const m = await requireMembership("/panel/equipo");
  const db = createAdminClient();
  const [{ data: members }, { data: invites }] = await Promise.all([
    db.from("agency_members").select("user_id, role, created_at").eq("agency_id", m.agency.id).order("created_at"),
    db.from("agency_invites").select("email, role, created_at, accepted_at").eq("agency_id", m.agency.id).is("accepted_at", null).order("created_at", { ascending: false }),
  ]);
  const people = await Promise.all((members ?? []).map(async (x) => {
    const { data } = await db.auth.admin.getUserById(x.user_id);
    return { ...x, email: data.user?.email ?? "—" };
  }));
  return (
    <PanelShell m={m} current="/panel/equipo">
      <div className="two">
        <section className="stack">
          <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Miembros</h2>
          <ul className="doclist">{people.map((p) => (
            <li key={p.user_id}>
              <div><b>{p.email}</b>{p.user_id === m.userId && <span className="muted"> · tú</span>}<div className="muted" style={{ fontSize: 13 }}>{ROLE[p.role]} · desde {new Date(p.created_at).toLocaleDateString("es-ES")}</div></div>
              {canManage(m) && p.role !== "owner" && p.user_id !== m.userId && (
                <form action={removeMemberAction}><input type="hidden" name="user_id" value={p.user_id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>Quitar</button></form>
              )}
            </li>
          ))}</ul>
          {!!invites?.length && (<>
            <h3 style={{ margin: "8px 0 0" }}>Invitaciones pendientes</h3>
            <ul className="doclist">{invites.map((i) => <li key={i.email + i.created_at}><div><b>{i.email}</b><div className="muted" style={{ fontSize: 13 }}>{ROLE[i.role]} · {new Date(i.created_at).toLocaleDateString("es-ES")}</div></div></li>)}</ul>
          </>)}
        </section>
        <section className="stack">
          <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Invitar a un agente</h2>
          {canManage(m) ? <InviteForm /> : <p className="muted">Pide a un administrador que te invite.</p>}
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>Envía el enlace por email o WhatsApp. El agente entra con ese mismo email y queda unido a la agencia.</p>
        </section>
      </div>
    </PanelShell>
  );
}

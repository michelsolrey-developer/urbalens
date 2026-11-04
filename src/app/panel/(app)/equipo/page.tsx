import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { InviteForm } from "@/components/panel/Forms";
import { removeMemberAction } from "@/app/panel/actions";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Team" : "Equipo", robots: { index: false } };
}

const ROLE: Record<string, [string, string]> = { owner: ["Propietario", "Owner"], admin: ["Administrador", "Admin"], agent: ["Agente", "Agent"] };

export default async function TeamPage() {
  const m = await requireMembership("/panel/equipo");
  const lang = await getLang();
  const t = makeT(lang);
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
          <h2 style={{ margin: 0 }}>{t("Miembros", "Members")}</h2>
          <ul className="doclist">{people.map((p) => (
            <li key={p.user_id}>
              <div><b>{p.email}</b>{p.user_id === m.userId && <span className="muted"> · {t("tú", "you")}</span>}<div className="muted" style={{ fontSize: 13 }}>{t(...(ROLE[p.role] ?? [p.role, p.role]))} · {t("desde", "since")} {new Date(p.created_at).toLocaleDateString(locale(lang))}</div></div>
              {canManage(m) && p.role !== "owner" && p.user_id !== m.userId && (
                <form action={removeMemberAction}><input type="hidden" name="user_id" value={p.user_id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>{t("Quitar", "Remove")}</button></form>
              )}
            </li>
          ))}</ul>
          {!!invites?.length && (<>
            <h3 style={{ margin: "8px 0 0" }}>{t("Invitaciones pendientes", "Pending invitations")}</h3>
            <ul className="doclist">{invites.map((i) => <li key={i.email + i.created_at}><div><b>{i.email}</b><div className="muted" style={{ fontSize: 13 }}>{t(...(ROLE[i.role] ?? [i.role, i.role]))} · {new Date(i.created_at).toLocaleDateString(locale(lang))}</div></div></li>)}</ul>
          </>)}
        </section>
        <section className="stack">
          <h2 style={{ margin: 0 }}>{t("Invitar a un agente", "Invite an agent")}</h2>
          {canManage(m) ? <InviteForm /> : <p className="muted">{t("Pide a un administrador que te invite.", "Ask an admin to invite you.")}</p>}
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>{t("Envía el enlace por email o WhatsApp. El agente entra con ese mismo email y queda unido a la agencia.", "Send the link by email or WhatsApp. The agent logs in with that same email and joins the agency.")}</p>
        </section>
      </div>
    </PanelShell>
  );
}

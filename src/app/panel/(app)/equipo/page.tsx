import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { InviteForm, RoleForm } from "@/components/panel/Forms";
import Link from "@/i18n/Link";
import { ASSIGNABLE, isRole, ROLE_DESC, ROLE_LABEL } from "@/lib/agency/roles-core";
import { removeMemberAction } from "@/app/panel/actions";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Team" : "Equipo", robots: { index: false } };
}

const roleName = (r: string): [string, string] => (isRole(r) ? ROLE_LABEL[r] : [r, r]);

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
              <div><b>{p.email}</b>{p.user_id === m.userId && <span className="muted"> · {t("tú", "you")}</span>}<div className="muted t-13">{t(...roleName(p.role))} · {t("desde", "since")} {new Date(p.created_at).toLocaleDateString(locale(lang))}</div></div>
              {canManage(m) && p.role !== "owner" && p.user_id !== m.userId && isRole(p.role) && (
                <div className="role-row">
                  <RoleForm userId={p.user_id} role={p.role} email={p.email} />
                  <form action={removeMemberAction}><input type="hidden" name="user_id" value={p.user_id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>{t("Quitar", "Remove")}</button></form>
                </div>
              )}
            </li>
          ))}</ul>
          {!!invites?.length && (<>
            <h3 style={{ margin: "8px 0 0" }}>{t("Invitaciones pendientes", "Pending invitations")}</h3>
            <ul className="doclist">{invites.map((i) => <li key={i.email + i.created_at}><div><b>{i.email}</b><div className="muted t-13">{t(...roleName(i.role))} · {new Date(i.created_at).toLocaleDateString(locale(lang))}</div></div></li>)}</ul>
          </>)}
        </section>
        <section className="stack">
          <h2 style={{ margin: 0 }}>{t("Invitar a alguien", "Invite someone")}</h2>
          {canManage(m) ? <InviteForm /> : <p className="muted">{t("Solo un administrador puede invitar o cambiar roles.", "Only an admin can invite people or change roles.")}</p>}
          <p className="muted" style={{ fontSize: 13, margin: 0 }}>{t("Envía el enlace por email o WhatsApp. La persona entra con ese mismo email y queda unida a la agencia. Empieza en Lectura: súbele el rol cuando haga falta.", "Send the link by email or WhatsApp. The person logs in with that same email and joins the agency. They start as Read only: raise their role when needed.")}</p>
          <h3 style={{ margin: "8px 0 0" }}>{t("Qué puede hacer cada rol", "What each role can do")}</h3>
          <dl className="role-legend">
            {ASSIGNABLE.map((r) => <div key={r}><dt>{t(...ROLE_LABEL[r])}</dt><dd>{t(...ROLE_DESC[r])}</dd></div>)}
          </dl>
          {canManage(m) && <p className="t-13" style={{ margin: 0 }}><Link href="/panel/ajustes/registro">{t("Ver el registro de actividad →", "See the activity log →")}</Link></p>}
        </section>
      </div>
    </PanelShell>
  );
}

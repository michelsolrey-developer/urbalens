import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { ACTIONS, isActionKey } from "@/lib/agency/audit-core";
import { minRole, ROLE_LABEL } from "@/lib/agency/roles-core";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Not allowed" : "Sin permiso", robots: { index: false } };
}

/** A donde llega quien intenta algo que su rol no permite: qué era, qué rol hace falta y a quién pedirlo. */
export default async function NoPermissionPage({ searchParams }: { searchParams: Promise<{ accion?: string }> }) {
  const m = await requireMembership("/panel");
  const t = makeT(await getLang());
  const key = (await searchParams).accion;
  const action = isActionKey(key) ? ACTIONS[key] : null;
  const need = action ? minRole(action.perm) : null;
  return (
    <PanelShell m={m} current="/panel">
      <section className="card stack" style={{ padding: 22, maxWidth: 640 }}>
        <h2 style={{ margin: 0 }}>{t("Tu rol no permite esta acción", "Your role doesn't allow this")}</h2>
        {action && need && (
          <p style={{ margin: 0 }}>
            {t(`Querías: ${action.label.toLowerCase()}. Hace falta el rol «${ROLE_LABEL[need][0]}» o superior, y el tuyo es «${ROLE_LABEL[m.role][0]}».`, `You tried to: ${action.label.toLowerCase()}. It needs the «${ROLE_LABEL[need][1]}» role or higher; yours is «${ROLE_LABEL[m.role][1]}».`)}
          </p>
        )}
        <p className="muted" style={{ margin: 0 }}>{t("No se ha cambiado nada. Si lo necesitas, pide a un administrador de tu agencia que te cambie el rol en Equipo.", "Nothing was changed. If you need it, ask an admin at your agency to change your role in Team.")}</p>
        <p style={{ margin: 0 }}><Link href="/panel/equipo">{t("Ver el equipo y los roles", "See the team and roles")}</Link> · <Link href="/panel">{t("Volver al panel", "Back to the dashboard")}</Link></p>
      </section>
    </PanelShell>
  );
}

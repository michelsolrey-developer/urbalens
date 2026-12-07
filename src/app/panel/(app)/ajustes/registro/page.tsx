import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMember } from "@/lib/agency/audit";
import { actionLabel } from "@/lib/agency/audit-core";
import { isRole, ROLE_LABEL } from "@/lib/agency/roles-core";
import { PanelShell } from "@/components/panel/PanelShell";
import Link from "@/i18n/Link";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Activity log" : "Registro de actividad", robots: { index: false } };
}

const PAGE = 100;
type Row = { id: number; at: string; actor: "persona" | "ia" | "sistema"; user_id: string | null; role: string | null; action: string; label: string | null; entity: string | null; entity_id: string | null; via: string | null };

/**
 * Registro de actividad de la agencia: quién hizo qué y cuándo, personas, IA y sistema.
 * Solo se añade. La base de datos no deja cambiar ni borrar filas, y cada una lleva el hash de la anterior:
 * aquí se comprueba la cadena entera y se dice si está intacta.
 */
export default async function AuditLogPage({ searchParams }: { searchParams: Promise<{ antes?: string; quien?: string }> }) {
  const m = await requireMember("registro.ver", "/panel/ajustes/registro");
  const lang = await getLang();
  const t = makeT(lang);
  const sp = await searchParams;
  const before = Number(sp.antes) > 0 ? Number(sp.antes) : null;
  const who = sp.quien === "ia" || sp.quien === "persona" || sp.quien === "sistema" ? sp.quien : null;
  const db = createAdminClient();
  let q = db.from("agency_audit_log").select("id, at, actor, user_id, role, action, label, entity, entity_id, via").eq("agency_id", m.agency.id).order("id", { ascending: false }).limit(PAGE);
  if (before) q = q.lt("id", before);
  if (who) q = q.eq("actor", who);
  const [{ data }, verify, { data: members }] = await Promise.all([
    q,
    db.rpc("audit_log_verify", { p_agency: m.agency.id }),
    db.from("agency_members").select("user_id").eq("agency_id", m.agency.id),
  ]);
  const rows = (data ?? []) as Row[];
  // Correo de cada persona del equipo (las que ya no están se muestran como «antiguo miembro»).
  const emails = new Map<string, string>();
  await Promise.all((members ?? []).map(async (x) => { const { data: u } = await db.auth.admin.getUserById(x.user_id); if (u.user?.email) emails.set(x.user_id, u.user.email); }));
  const broken = (verify.data as { broken_id: number }[] | null)?.[0]?.broken_id ?? null;
  const fmt = new Intl.DateTimeFormat(locale(lang), { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });
  const WHO = { persona: t("Persona", "Person"), ia: t("IA", "AI"), sistema: t("Sistema", "System") };
  const last = rows.at(-1)?.id;
  const filter = (q: string | null, label: string) => <Link href={q ? `/panel/ajustes/registro?quien=${q}` : "/panel/ajustes/registro"} className={`chip${who === q ? " on" : ""}`} aria-current={who === q ? "page" : undefined}>{label}</Link>;

  return (
    <PanelShell m={m} current="/panel/ajustes" back>
      <div className="stack">
        <div className="stack" style={{ gap: 6 }}>
          <h2 style={{ margin: 0 }}>{t("Registro de actividad", "Activity log")}</h2>
          <p className="muted" style={{ margin: 0, maxWidth: 720 }}>{t("Cada acción que alguien del equipo inicia en el panel, lo que hace la IA y lo que envía Urbalens. No se puede editar ni borrar: ni vosotros, ni nosotros.", "Every action someone on the team starts in the dashboard, what the AI does and what Urbalens sends. It can't be edited or deleted: not by you, not by us.")}</p>
        </div>
        {verify.error ? (
          <p className="audit-chain warn" role="status">{t("No se ha podido comprobar la cadena ahora. Vuelve a cargar la página en un momento.", "The chain couldn't be checked right now. Reload the page in a moment.")}</p>
        ) : broken ? (
          <p className="audit-chain bad" role="alert">{t(`La cadena no cuadra a partir de la entrada ${broken}. Escríbenos: puede que alguien haya manipulado la base de datos.`, `The chain breaks at entry ${broken}. Contact us: someone may have tampered with the database.`)}</p>
        ) : (
          <p className="audit-chain ok" role="status">{t("Cadena intacta: cada entrada lleva el hash de la anterior y todas cuadran.", "Chain intact: each entry carries the hash of the previous one and they all match.")}</p>
        )}
        <nav className="chips" aria-label={t("Filtrar por quién", "Filter by who")}>
          {filter(null, t("Todo", "All"))}{filter("persona", WHO.persona)}{filter("ia", WHO.ia)}{filter("sistema", WHO.sistema)}
        </nav>
        {rows.length === 0 ? (
          <p className="muted">{before ? t("No hay más entradas.", "No more entries.") : t("Aún no hay actividad registrada. Aparecerá aquí a partir de ahora.", "No activity logged yet. It will show up here from now on.")}</p>
        ) : (
          <ol className="audit-list">
            {rows.map((r) => {
              const denied = r.action.startsWith("denegado:");
              return (
                <li key={r.id} className={denied ? "denied" : undefined}>
                  <span className={`audit-who ${r.actor}`}>{WHO[r.actor]}</span>
                  <div className="audit-main">
                    <b>{actionLabel(r.action)}</b>{r.label && <span className="muted"> · {r.label}</span>}
                    <div className="muted t-13">
                      {r.user_id ? (emails.get(r.user_id) ?? t("antiguo miembro", "former member")) : r.actor === "ia" ? t("agente de IA", "AI agent") : "Urbalens"}
                      {r.role && isRole(r.role) && <> · {t(...ROLE_LABEL[r.role])}</>}
                      {r.entity && <> · {r.entity}{r.entity_id && <code className="audit-id"> {r.entity_id.slice(0, 8)}</code>}</>}
                    </div>
                  </div>
                  <time dateTime={r.at} className="muted t-13">{fmt.format(new Date(r.at))}</time>
                </li>
              );
            })}
          </ol>
        )}
        {rows.length === PAGE && last && <p style={{ margin: 0 }}><Link href={`/panel/ajustes/registro?antes=${last}${who ? `&quien=${who}` : ""}`}>{t("Ver entradas anteriores →", "See older entries →")}</Link></p>}
      </div>
    </PanelShell>
  );
}

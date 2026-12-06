import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { requireMembership } from "@/lib/agency/service";
import { listAgents } from "@/lib/agency/agents";
import { CATALOG } from "@/lib/agency/agents-core";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Agents" : "Agentes", robots: { index: false } };
}

/** Hace 7 días, en ISO (para las cifras de la semana). */
const weekAgo = () => new Date(Date.now() - 7 * 86_400_000).toISOString();

/** Agentes: lo que trabajan por la agencia, por proceso. Cada uno se configura con instrucciones en texto. */
export default async function AgentsPage() {
  const m = await requireMembership("/panel/agentes");
  const t = makeT(await getLang());
  const db = createAdminClient();
  const week = weekAgo();
  const [agents, { count: read }, { count: proposed }, { count: sent }, { count: inboxes }] = await Promise.all([
    listAgents(m.agency.id),
    db.from("agency_inbox_messages").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).neq("kind", "otro").gte("created_at", week),
    db.from("agency_agent_runs").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).eq("status", "propuesta"),
    db.from("agency_agent_runs").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).eq("status", "enviada").gte("decided_at", week),
    db.from("agency_connections").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).eq("status", "activa"),
  ]);
  const groups: ["operacion" | "captacion", string][] = [["operacion", t("Alquiler y venta", "Rentals and sales")], ["captacion", t("Captación", "Prospecting")]];
  return (
    <PanelShell m={m} current="/panel/agentes" title={t("Agentes", "Agents")} sub={t("Lo que trabajan por ti y cómo lo hacen. Tú decides qué hacen solos y qué te preguntan.", "What they work on for you and how. You decide what they do alone and what they ask you.")}>
      <div className="ag">
        <div className="ag-sum">
          <span><b>{read ?? 0}</b>{t("interesados leídos esta semana", "enquiries read this week")}</span>
          <span><b>{proposed ?? 0}</b>{t("propuestas esperando tu aprobación", "proposals awaiting your approval")}</span>
          <span><b>{sent ?? 0}</b>{t("respuestas enviadas esta semana", "replies sent this week")}</span>
        </div>
        {!inboxes && <p className="ag-note">{t("Para que los agentes lean a tus interesados, conecta el correo de la agencia.", "For the agents to read your enquiries, connect the agency email.")} <Link href="/panel/ajustes/correo">{t("Conectar el correo", "Connect email")}</Link></p>}
        {groups.map(([g, label]) => (
          <section key={g}>
            <h2 className="ag-proc">{label}</h2>
            <div className="ag-list">
              {CATALOG.filter((c) => c.group === g).map((c) => {
                const a = agents.get(c.kind);
                const on = !!a?.enabled;
                return (
                  <div className="ag-row" key={c.kind}>
                    <div><b>{t(...c.name)}</b><p>{t(...c.desc)}</p></div>
                    <span className={`ag-state${on ? " on" : ""}`}><i />{c.ready ? (on ? t("Activo", "Active") : t("Sin activar", "Not active")) : c.where ? t("Incluido en interesados", "Part of lead qualification") : t("Próximamente", "Coming soon")}</span>
                    {c.ready ? <Link className={`btn ${on ? "ghost" : "acc"} sm`} href={`/panel/agentes/${c.kind}`}>{on ? t("Configurar", "Configure") : t("Configurar y activar", "Set up and activate")}</Link>
                      : c.where ? <Link className="btn ghost sm" href={c.where}>{t("Configurar en interesados", "Set up in lead qualification")}</Link> : <span />}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </PanelShell>
  );
}

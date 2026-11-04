import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { getChat, listChats, reportSummary } from "@/lib/agency/assistant";
import { STARTERS, STARTERS_EN } from "@/lib/agency/assistant-core";
import { AGENT_STARTERS, AGENT_STARTERS_EN } from "@/lib/agency/agent-core";
import { getLang } from "@/i18n/server";
import { locale, makeT, type Lang } from "@/i18n/core";
import { getAgentChat } from "@/lib/ai/agent";
import { Assistant } from "@/components/panel/Assistant";
import { AgentChat } from "@/components/panel/AgentChat";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Assistant" : "Asistente", robots: { index: false } };
}

const ago = (iso: string, lang: Lang) => {
  const d = (Date.now() - new Date(iso).getTime()) / 60000;
  const en = lang === "en";
  if (d < 60) return en ? `${Math.max(1, Math.round(d))} min ago` : `hace ${Math.max(1, Math.round(d))} min`;
  if (d < 1440) return en ? `${Math.round(d / 60)} h ago` : `hace ${Math.round(d / 60)} h`;
  return new Date(iso).toLocaleDateString(locale(lang), { day: "numeric", month: "short" });
};

/**
 * Asistente del panel. Por defecto, el agente de IA con herramientas (CRM, analítica, altas con
 * confirmación). «Consultar una vivienda» abre el flujo de dirección → referencia catastral → informe.
 */
export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string; modo?: string; pregunta?: string }> }) {
  const m = await requireMembership("/panel/asistente");
  const { c, modo, pregunta } = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const [agentChat, chat, chats] = await Promise.all([c ? getAgentChat(m, c) : null, c ? getChat(m, c) : null, listChats(m, 20)]);
  const summary = chat?.report_id ? await reportSummary(chat.report_id) : null;
  const vivienda = !!chat || (!agentChat && modo === "vivienda");
  const current = agentChat?.id ?? chat?.id ?? null;
  return (
    <div className="as-page">
      <aside className="as-history" aria-label={t("Conversaciones recientes", "Recent conversations")}>
        <Link href="/panel/asistente" className="btn acc as-history-new">{t("Nueva conversación", "New conversation")}</Link>
        <Link href="/panel/asistente?modo=vivienda" className="btn ghost as-history-new">{t("Consultar una vivienda", "Look up a home")}</Link>
        <div className="eyebrow">{t("Recientes", "Recent")}</div>
        {chats.length ? chats.map((x) => (
          <Link key={x.id} href={`/panel/asistente?c=${x.id}`} className={x.id === current ? "on" : undefined}>
            <b>{x.kind === "agente" ? x.query : x.address ?? x.query}</b>
            <span>{x.kind === "agente" ? t("Agente", "Agent") : x.verified_at ? t("Vivienda verificada", "Verified home") : t("Vivienda sin verificar", "Unverified home")} · {ago(x.updated_at, lang)}</span>
          </Link>
        )) : <p className="muted">{t("Aún no hay conversaciones.", "No conversations yet.")}</p>}
      </aside>
      {vivienda
        ? <Assistant key={chat?.id ?? "nueva"} initial={chat} initialSummary={summary} starters={lang === "en" ? STARTERS_EN : STARTERS} />
        : <AgentChat key={agentChat?.id ?? "nuevo"} initial={agentChat ? { id: agentChat.id, messages: agentChat.messages, actions: agentChat.actions } : null} starters={lang === "en" ? AGENT_STARTERS_EN : AGENT_STARTERS} ask={!agentChat && pregunta ? pregunta.slice(0, 600) : undefined} />}
    </div>
  );
}

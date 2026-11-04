import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { getChat, listChats, reportSummary } from "@/lib/agency/assistant";
import { STARTERS } from "@/lib/agency/assistant-core";
import { AGENT_STARTERS } from "@/lib/agency/agent-core";
import { getAgentChat } from "@/lib/ai/agent";
import { Assistant } from "@/components/panel/Assistant";
import { AgentChat } from "@/components/panel/AgentChat";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Asistente", robots: { index: false } };

const ago = (iso: string) => {
  const d = (Date.now() - new Date(iso).getTime()) / 60000;
  if (d < 60) return `hace ${Math.max(1, Math.round(d))} min`;
  if (d < 1440) return `hace ${Math.round(d / 60)} h`;
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
};

/**
 * Asistente del panel. Por defecto, el agente de IA con herramientas (CRM, analítica, altas con
 * confirmación). «Consultar una vivienda» abre el flujo de dirección → referencia catastral → informe.
 */
export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string; modo?: string }> }) {
  const m = await requireMembership("/panel/asistente");
  const { c, modo } = await searchParams;
  const [agentChat, chat, chats] = await Promise.all([c ? getAgentChat(m, c) : null, c ? getChat(m, c) : null, listChats(m, 20)]);
  const summary = chat?.report_id ? await reportSummary(chat.report_id) : null;
  const vivienda = !!chat || (!agentChat && modo === "vivienda");
  const current = agentChat?.id ?? chat?.id ?? null;
  return (
    <div className="as-page">
      <aside className="as-history" aria-label="Conversaciones recientes">
        <Link href="/panel/asistente" className="btn acc as-history-new">Nueva conversación</Link>
        <Link href="/panel/asistente?modo=vivienda" className="btn ghost as-history-new">Consultar una vivienda</Link>
        <div className="eyebrow">Recientes</div>
        {chats.length ? chats.map((x) => (
          <Link key={x.id} href={`/panel/asistente?c=${x.id}`} className={x.id === current ? "on" : undefined}>
            <b>{x.kind === "agente" ? x.query : x.address ?? x.query}</b>
            <span>{x.kind === "agente" ? "Agente" : x.verified_at ? "Vivienda verificada" : "Vivienda sin verificar"} · {ago(x.updated_at)}</span>
          </Link>
        )) : <p className="muted">Aún no hay conversaciones.</p>}
      </aside>
      {vivienda
        ? <Assistant key={chat?.id ?? "nueva"} initial={chat} initialSummary={summary} starters={STARTERS} />
        : <AgentChat key={agentChat?.id ?? "nuevo"} initial={agentChat ? { id: agentChat.id, messages: agentChat.messages, actions: agentChat.actions } : null} starters={AGENT_STARTERS} />}
    </div>
  );
}

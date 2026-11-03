import type { Metadata } from "next";
import Link from "next/link";
import { requireMembership } from "@/lib/agency/service";
import { getChat, listChats, reportSummary } from "@/lib/agency/assistant";
import { STARTERS } from "@/lib/agency/assistant-core";
import { Assistant } from "@/components/panel/Assistant";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Asistente", robots: { index: false } };

const ago = (iso: string) => {
  const d = (Date.now() - new Date(iso).getTime()) / 60000;
  if (d < 60) return `hace ${Math.max(1, Math.round(d))} min`;
  if (d < 1440) return `hace ${Math.round(d / 60)} h`;
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
};

export default async function AssistantPage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const m = await requireMembership("/panel/asistente");
  const { c } = await searchParams;
  const [chat, chats] = await Promise.all([c ? getChat(m, c) : Promise.resolve(null), listChats(m)]);
  const summary = chat?.report_id ? await reportSummary(chat.report_id) : null;
  return (
    <div className="as-page">
      <aside className="as-history" aria-label="Consultas recientes">
        <Link href="/panel/asistente" className="btn acc as-history-new">Nueva consulta</Link>
        <div className="eyebrow">Recientes</div>
        {chats.length ? chats.map((x) => (
          <Link key={x.id} href={`/panel/asistente?c=${x.id}`} className={x.id === chat?.id ? "on" : undefined}>
            <b>{x.address ?? x.query}</b>
            <span>{x.verified_at ? "Verificada" : "Sin verificar"} · {ago(x.updated_at)}</span>
          </Link>
        )) : <p className="muted">Aún no has hecho ninguna consulta.</p>}
      </aside>
      <Assistant key={chat?.id ?? "nueva"} initial={chat} initialSummary={summary} starters={STARTERS} />
    </div>
  );
}

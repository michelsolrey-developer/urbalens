import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ReportView } from "@/components/ReportView";
import { ReportAssistant, ReportTools, UnlockButton } from "@/components/ReportExtras";
import { getAccountType, PARTICULAR_ONLY, reportsLeft } from "@/lib/accounts";
import { FREE_REPORTS, REPORT_CHAT_LIMIT } from "@/lib/accounts-core";
import { PARTICULAR_STARTERS, type ChatMessage } from "@/lib/agency/assistant-core";
import type { ReportInput, ReportSummary } from "@/lib/report/types";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Informe", robots: { index: false } };

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const { data: r } = await db
    .from("reports")
    .select("id, kind, input, summary, sections, created_at, user_id, unlocked_at, properties(ref_catastral, address, year_built, built_m2, use, floor, door)")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!r.unlocked_at) return <Preview r={r} userId={user?.id ?? null} />;

  // Informe completo: cualquiera con el enlace puede verlo, descargarlo y compartirlo.
  const isOwner = !!user && r.user_id === user.id;
  const canUseReaders = !!user && (isOwner || !r.user_id);
  let chat: { messages: ChatMessage[]; questions: number } | null = null;
  if (isOwner) {
    const { data } = await db.from("report_chats").select("messages, questions").eq("report_id", id).eq("user_id", user.id).maybeSingle();
    chat = { messages: (data?.messages ?? []) as ChatMessage[], questions: data?.questions ?? 0 };
  }
  return (
    <ReportView
      r={r}
      signedIn={!!user}
      owner={canUseReaders}
      before={<ReportTools />}
      after={isOwner && chat ? <ReportAssistant reportId={id} initial={chat.messages} left={REPORT_CHAT_LIMIT - chat.questions} starters={PARTICULAR_STARTERS} /> : null}
    />
  );
}

/** Vista previa: dirección, semáforo y titulares de los puntos rojos. El resto, con la cuenta gratuita. */
async function Preview({ r, userId }: { r: { id: string; input: unknown; summary: unknown; created_at: string; user_id: string | null; properties: unknown }; userId: string | null }) {
  const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { ref_catastral: string; address: string | null } | null;
  const sum = r.summary as ReportSummary;
  const input = r.input as ReportInput;
  const reds = sum.issues.filter((i) => i.level === "red").slice(0, 5);
  const type = userId ? await getAccountType(userId) : null;
  const left = userId && type !== "agencia" ? await reportsLeft(userId) : 0;
  const foreign = !!userId && !!r.user_id && r.user_id !== userId;

  return (
    <div className="wrap">
      <div className="rep-head">
        <div>
          <div className="eyebrow">Vista previa · datos consultados el {new Date(r.created_at).toLocaleDateString("es-ES")}</div>
          <h1>{p?.address ?? input.query}</h1>
          <div className="muted">Ref. catastral <span style={{ fontFamily: "var(--f-mono)", fontSize: 13 }}>{p?.ref_catastral}</span></div>
        </div>
      </div>
      <div className="card verdict">
        <div className="lights">
          <div className="light r"><b className="num">{sum.red}</b><span>Rojas</span></div>
          <div className="light a"><b className="num">{sum.amber}</b><span>Ámbar</span></div>
          <div className="light g"><b className="num">{sum.green}</b><span>Verdes</span></div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>{reds.length ? "Lo más importante" : "Sin alertas rojas"}</div>
          {reds.length ? <ul className="issues">{reds.map((i, k) => <li key={k}><span className="dot red" /><span>{i.text}</span></li>)}</ul>
            : <p className="muted" style={{ margin: 0 }}>Ninguna comprobación ha salido en rojo. El detalle de las ámbar y verdes está en el informe completo.</p>}
        </div>
      </div>

      <section className="card rep-lock">
        <div>
          <div className="eyebrow">Informe completo</div>
          <h2>Ve el edificio, el coste a 10 años, los riesgos, el entorno y el mercado, con la fuente de cada dato.</h2>
          <p className="muted">También podrás descargarlo en PDF, compartirlo y preguntar al asistente de IA sobre este piso.</p>
        </div>
        <div className="rep-lock-cta">
          {!userId ? (
            <>
              <Link className="btn acc" href={`/login?next=/informe/${r.id}`}>Crear mi cuenta gratis</Link>
              <span className="muted" style={{ fontSize: 13 }}>La cuenta de prueba incluye {FREE_REPORTS} informes completos. ¿Ya tienes cuenta? <Link href={`/login?next=/informe/${r.id}`}>Entra</Link>.</span>
            </>
          ) : type === "agencia" ? (
            <p className="muted" style={{ margin: 0 }}>{PARTICULAR_ONLY} <Link href="/panel">Ir al panel</Link></p>
          ) : foreign ? (
            <p className="muted" style={{ margin: 0 }}>Este informe lo creó otra persona. <Link href="/particulares#informe">Crea el tuyo</Link>.</p>
          ) : left > 0 ? (
            <UnlockButton reportId={r.id} left={left} />
          ) : (
            <>
              <p style={{ margin: 0 }}>Ya has usado tus {FREE_REPORTS} informes gratis de la cuenta de prueba.</p>
              <Link className="btn acc" href="/precios">Ver planes</Link>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

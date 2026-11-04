import Link from "@/i18n/Link";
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
import { after } from "next/server";
import { getLang } from "@/i18n/server";
import { locale, makeT, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { reportContent, translateReport } from "@/lib/report/translate";
import { PARTICULAR_STARTERS_EN } from "@/lib/agency/assistant-core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Report" : "Informe", robots: { index: false } };
}

const UUID = /^[0-9a-f-]{36}$/i;

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const db = createAdminClient();
  const { data: r } = await db
    .from("reports")
    .select("id, kind, input, summary, sections, translations, created_at, user_id, unlocked_at, properties(ref_catastral, address, year_built, built_m2, use, floor, door)")
    .eq("id", id)
    .maybeSingle();
  if (!r) notFound();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const lang = await getLang();
  // En inglés, el contenido del informe se traduce con IA la primera vez y se guarda.
  const content = reportContent(r, lang);
  if (content.pending) after(() => translateReport(r.id).catch((e) => console.error("report translate", e)));
  const view = { ...r, sections: content.sections, summary: content.summary };
  const notice = content.pending ? <TranslatingNotice /> : null;

  if (!r.unlocked_at) return <>{notice && <div className="wrap">{notice}</div>}<Preview r={view} userId={user?.id ?? null} lang={lang} /></>;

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
      r={view}
      lang={lang}
      signedIn={!!user}
      owner={canUseReaders}
      before={<>{notice}<ReportTools /></>}
      after={isOwner && chat ? <ReportAssistant reportId={id} initial={chat.messages} left={REPORT_CHAT_LIMIT - chat.questions} starters={lang === "en" ? PARTICULAR_STARTERS_EN : PARTICULAR_STARTERS} /> : null}
    />
  );
}

/** Aviso mientras se traduce el informe al inglés (unos segundos; al recargar ya sale traducido). */
function TranslatingNotice() {
  return <div className="card acc-notice no-print" role="status" style={{ marginTop: 16 }}>We are translating this report into English with AI. It takes under a minute: refresh the page to see it. Meanwhile, the details are shown in Spanish.</div>;
}

/** Vista previa: dirección, semáforo y titulares de los puntos rojos. El resto, con la cuenta gratuita. */
async function Preview({ r, userId, lang }: { r: { id: string; input: unknown; summary: unknown; created_at: string; user_id: string | null; properties: unknown }; userId: string | null; lang: Lang }) {
  const t = makeT(lang);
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
          <div className="eyebrow">{t("Vista previa · datos consultados el", "Preview · data checked on")} {new Date(r.created_at).toLocaleDateString(locale(lang))}</div>
          <h1>{p?.address ?? input.query}</h1>
          <div className="muted">{t("Ref. catastral", "Cadastral ref.")} <span style={{ fontFamily: "var(--f-mono)", fontSize: 13 }}>{p?.ref_catastral}</span></div>
        </div>
      </div>
      <div className="card verdict">
        <div className="lights">
          <div className="light r"><b className="num">{sum.red}</b><span>{t("Rojas", "Red")}</span></div>
          <div className="light a"><b className="num">{sum.amber}</b><span>{t("Ámbar", "Amber")}</span></div>
          <div className="light g"><b className="num">{sum.green}</b><span>{t("Verdes", "Green")}</span></div>
        </div>
        <div>
          <div className="eyebrow" style={{ marginBottom: 8 }}>{reds.length ? t("Lo más importante", "The most important points") : t("Sin alertas rojas", "No red alerts")}</div>
          {reds.length ? <ul className="issues">{reds.map((i, k) => <li key={k}><span className="dot red" /><span>{i.text}</span></li>)}</ul>
            : <p className="muted" style={{ margin: 0 }}>{t("Ninguna comprobación ha salido en rojo. El detalle de las ámbar y verdes está en el informe completo.", "No check came out red. The details of the amber and green ones are in the full report.")}</p>}
        </div>
      </div>

      <section className="card rep-lock">
        <div>
          <div className="eyebrow">{t("Informe completo", "Full report")}</div>
          <h2>{t("Ve el edificio, el coste a 10 años, los riesgos, el entorno y el mercado, con la fuente de cada dato.", "See the building, the 10-year cost, the risks, the surroundings and the market, with the source of every figure.")}</h2>
          <p className="muted">{t("También podrás descargarlo en PDF, compartirlo y preguntar al asistente de IA sobre este piso.", "You can also download it as a PDF, share it and ask the AI assistant about this flat.")}</p>
        </div>
        <div className="rep-lock-cta">
          {!userId ? (
            <>
              <Link className="btn acc" href={`/login?next=/informe/${r.id}`}>{t("Crear mi cuenta gratis", "Create my free account")}</Link>
              <span className="muted" style={{ fontSize: 13 }}>{t(`La cuenta de prueba incluye ${FREE_REPORTS} informes completos. ¿Ya tienes cuenta?`, `The trial account includes ${FREE_REPORTS} full reports. Already have an account?`)} <Link href={`/login?next=/informe/${r.id}`}>{t("Entra", "Log in")}</Link>.</span>
            </>
          ) : type === "agencia" ? (
            <p className="muted" style={{ margin: 0 }}>{tr(PARTICULAR_ONLY, lang)} <Link href="/panel">{t("Ir al panel", "Go to the dashboard")}</Link></p>
          ) : foreign ? (
            <p className="muted" style={{ margin: 0 }}>{t("Este informe lo creó otra persona.", "Someone else created this report.")} <Link href="/particulares#informe">{t("Crea el tuyo", "Create your own")}</Link>.</p>
          ) : left > 0 ? (
            <UnlockButton reportId={r.id} left={left} />
          ) : (
            <>
              <p style={{ margin: 0 }}>{t(`Ya has usado tus ${FREE_REPORTS} informes gratis de la cuenta de prueba.`, `You have used your ${FREE_REPORTS} free trial reports.`)}</p>
              <Link className="btn acc" href="/precios">{t("Ver planes", "See plans")}</Link>
            </>
          )}
        </div>
      </section>
    </div>
  );
}

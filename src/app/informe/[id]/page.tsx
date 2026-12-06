import Link from "@/i18n/Link";
import { TranslatingNotice } from "@/components/TranslatingNotice";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { ReportView, ToneMark } from "@/components/ReportView";
import { goVerdict } from "@/lib/report/advisor";
import { TrackView } from "@/components/TrackView";
import { ReportAssistant, ReportTools, UnlockButton } from "@/components/ReportExtras";
import { getAccountType, PARTICULAR_ONLY, reportsLeft } from "@/lib/accounts";
import { FREE_REPORTS, REPORT_CHAT_LIMIT } from "@/lib/accounts-core";
import { PARTICULAR_STARTERS, type ChatMessage } from "@/lib/agency/assistant-core";
import type { ReportInput, ReportSections } from "@/lib/report/types";
import { after } from "next/server";
import { getLang } from "@/i18n/server";
import { locale, makeT, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { reportContent, translateReport } from "@/lib/report/translate";
import { readableAddress } from "@/lib/report/address";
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
  // El informe, la sesión y el idioma no dependen entre sí: se piden a la vez.
  const [{ data: r }, { data: { user } }, lang] = await Promise.all([
    db.from("reports")
      .select("id, kind, input, summary, sections, translations, created_at, user_id, unlocked_at, photo_review, properties(ref_catastral, address, year_built, built_m2, use, floor, door, lat)")
      .eq("id", id)
      .maybeSingle(),
    createClient().then((sb) => sb.auth.getUser()),
    getLang(),
  ]);
  if (!r) notFound();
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
      before={notice}
      tools={<ReportTools />}
      after={isOwner && chat ? <ReportAssistant reportId={id} initial={chat.messages} left={REPORT_CHAT_LIMIT - chat.questions} starters={lang === "en" ? PARTICULAR_STARTERS_EN : PARTICULAR_STARTERS} /> : null}
    />
  );
}

/** Aviso mientras se traduce el informe al inglés (unos segundos; al recargar ya sale traducido). */

/** Vista previa: dirección, semáforo y titulares de los puntos rojos. El resto, con la cuenta gratuita. */
async function Preview({ r, userId, lang }: { r: { id: string; input: unknown; summary: unknown; sections: unknown; created_at: string; user_id: string | null; properties: unknown }; userId: string | null; lang: Lang }) {
  const t = makeT(lang);
  const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { ref_catastral: string; address: string | null } | null;
  const input = r.input as ReportInput;
  const go = goVerdict(r.sections as ReportSections, input, lang);
  const GO = { adelante: "bien", aclara: "atencion", para: "problema", descarta: "problema", sin_datos: "sin_datos" } as const;
  const type = userId ? await getAccountType(userId) : null;
  const left = userId && type !== "agencia" ? await reportsLeft(userId) : 0;
  const addr = p?.address ? readableAddress(p.address, lang) : { line: input.query, place: null };
  const foreign = !!userId && !!r.user_id && r.user_id !== userId;

  return (
    <div className="rp">
      <TrackView step="vista_previa" kind={input.kind === "alquiler" ? "alquiler" : "compra"} />
      <header className="rp-head">
        <div className="wrap rp-head-in">
          <h1>{addr.line}</h1>
          {addr.place && <p className="rp-meta">{addr.place}</p>}
          <p className="rp-date">{t("Vista previa · datos consultados el", "Preview · data checked on")} {new Date(r.created_at).toLocaleDateString(locale(lang))} · {t("Ref. catastral", "Cadastral ref.")} {p?.ref_catastral}</p>
        </div>
      </header>
      <div className="wrap rp-body">
        <div className="rp-col">
      <section className={`rp-q rp-go ${GO[go.level]}`} id="veredicto">
        <h2>{t("¿Sigo adelante?", "Should I go ahead?")}</h2>
        <p className="rp-go-v"><span className="rp-mk"><ToneMark tone={GO[go.level]} size={30} /></span><span>{go.title}</span></p>
        <p className="rp-go-line">{go.line}</p>
        {!!go.against.length && (
          <>
            <h3>{t("Por qué", "Why")}</h3>
            <ul className="rp-fs">{go.against.map((x) => (
              <li key={x.id} className={`rp-f ${x.tone}`}><span className="rp-mk"><ToneMark tone={x.tone} /></span><div><p>{x.text}</p><small>{x.source}</small></div></li>
            ))}</ul>
          </>
        )}
      </section>

      <section className="card rep-lock">
        <div>
          <h2>{t("El informe completo te da los motivos, tu plan paso a paso, las fotos oficiales del edificio y la zona, y responde si es buen precio, cuánto te costará, qué preguntar, cómo es vivir ahí y qué revisar antes de firmar.", "The full report gives you the reasons, your step-by-step plan, official photos of the building and the area, and answers whether it's a good price, what it will cost you, what to ask, what it's like to live there and what to check before signing.")}</h2>
          <p className="muted">{t("También podrás descargarlo en PDF, compartirlo y preguntar al asistente de IA sobre este piso.", "You can also download it as a PDF, share it and ask the AI assistant about this flat.")}</p>
        </div>
        <div className="rep-lock-cta">
          {!userId ? (
            <>
              <Link className="btn acc" href={`/login?next=/informe/${r.id}`}>{t("Crear mi cuenta gratis", "Create my free account")}</Link>
              <span className="muted t-13">{t(`Tus ${FREE_REPORTS} primeros informes completos son gratis; después, 9,99 € por piso. ¿Ya tienes cuenta?`, `Your first ${FREE_REPORTS} full reports are free; after that, €9.99 per flat. Already have an account?`)} <Link href={`/login?next=/informe/${r.id}`}>{t("Entra", "Log in")}</Link>.</span>
            </>
          ) : type === "agencia" ? (
            <p className="muted" style={{ margin: 0 }}>{tr(PARTICULAR_ONLY, lang)} <Link href="/panel">{t("Ir al panel", "Go to the dashboard")}</Link></p>
          ) : foreign ? (
            <p className="muted" style={{ margin: 0 }}>{t("Este informe lo creó otra persona.", "Someone else created this report.")} <Link href="/#informe">{t("Crea el tuyo", "Create your own")}</Link>.</p>
          ) : left > 0 ? (
            <UnlockButton reportId={r.id} left={left} />
          ) : (
            <>
              <p style={{ margin: 0 }}>{t(`Ya has usado tus ${FREE_REPORTS} informes gratis de la cuenta de prueba.`, `You have used your ${FREE_REPORTS} free trial reports.`)}</p>
              <Link className="btn acc" href="/precios">{t("Ver planes", "See plans")}</Link>
            </>
          )}
        </div>
        {(!userId || (type !== "agencia" && !foreign && left > 0)) && (
          <ul className="rep-trust">
            <li>{t("Sin tarjeta: la cuenta es gratis y trae 3 informes completos.", "No card needed: the account is free and includes 3 full reports.")}</li>
            <li>{t("Después decides tú: 9,99 € por piso o un plan. Nada se cobra solo.", "After that, you decide: €9.99 per flat or a plan. Nothing is charged automatically.")}</li>
            <li>{t("Cada dato sale de un registro oficial y lleva su fuente.", "Every figure comes from an official register and shows its source.")} <Link href="/fuentes">{t("Ver las fuentes", "See the sources")}</Link></li>
          </ul>
        )}
      </section>
        </div>
      </div>
    </div>
  );
}

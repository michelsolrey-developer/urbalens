import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ReportView } from "@/components/ReportView";
import { Suspense } from "react";
import { after } from "next/server";
import { LangSwitch } from "@/components/LangSwitch";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { reportContent, translateReport } from "@/lib/report/translate";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Property report" : "Informe del inmueble", robots: { index: false, follow: false } };
}

const HEX = /^#[0-9a-f]{6}$/i;
const TOKEN = /^[A-Za-z0-9_-]{12,40}$/;

/** Informe compartido por una agencia: su marca y su comentario firmado, con los datos verificados intactos. */
export default async function SharedReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!TOKEN.test(token)) notFound();
  const db = createAdminClient();
  // aislado: búsqueda por token aleatorio del enlace compartido; el enlace decide la agencia
  const { data: share } = await db.from("agency_shares").select("report_id, agent_comment, agent_name, revoked_at, created_at, agencies(name, brand_color, logo_url, contact_email, contact_phone, website)").eq("token", token).maybeSingle();
  if (!share || share.revoked_at) notFound();
  const { data: r } = await db.from("reports").select("id, kind, input, summary, sections, translations, created_at, photo_review, properties(ref_catastral, address, year_built, built_m2, use, floor, door, lat)").eq("id", share.report_id).maybeSingle();
  if (!r) notFound();
  await db.rpc("share_viewed", { p_token: token });
  const ag = (Array.isArray(share.agencies) ? share.agencies[0] : share.agencies) as { name: string; brand_color: string; logo_url: string | null; contact_email: string | null; contact_phone: string | null; website: string | null };
  const brand = HEX.test(ag.brand_color) ? ag.brand_color : undefined;
  const lang = await getLang();
  const t = makeT(lang);
  const content = reportContent(r, lang);
  if (content.pending) after(() => translateReport(r.id).catch((e) => console.error("report translate", e)));

  return (
    <div style={brand ? ({ "--brand": brand } as React.CSSProperties) : undefined}>
      <div className="brandbar">
        <div className="wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {ag.logo_url ? <img src={ag.logo_url} alt={ag.name} /> : <b style={{ fontFamily: "var(--f-display)", fontSize: 26 }}>{ag.name}</b>}
          <div className="who">
            {ag.logo_url && <div style={{ color: "var(--ink)", fontWeight: 500 }}>{ag.name}</div>}
            {[ag.contact_phone, ag.contact_email].filter(Boolean).join(" · ")}
            {ag.website && <> · <a href={ag.website} target="_blank" rel="noopener noreferrer">{ag.website.replace(/^https?:\/\//, "")}</a></>}
          </div>
          <Suspense><LangSwitch /></Suspense>
        </div>
      </div>
      <ReportView
        r={{ ...r, sections: content.sections, summary: content.summary }}
        lang={lang}
        signedIn={false}
        shared
        before={
          <div className="stack" style={{ paddingTop: 22 }}>
            {share.agent_comment && (
              <div className="card agent-note">
                <div className="eyebrow">{t("Comentario de", "Comment from")} {share.agent_name || ag.name} · {new Date(share.created_at).toLocaleDateString(locale(lang))}</div>
                <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{share.agent_comment}</p>
                <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>{t("Opinión de la agencia. No forma parte de los datos verificados.", "The agency's opinion. It is not part of the verified data.")}</div>
              </div>
            )}
            {content.pending && <p className="muted" style={{ margin: 0, fontSize: 13 }}>We are translating this report into English. Refresh in a minute to see it; meanwhile the details are in Spanish.</p>}
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Datos públicos oficiales recopilados por Urbalens, con la fuente de cada uno. La agencia no puede modificarlos.", "Official public data gathered by Urbalens, each with its source. The agency cannot change it.")}</p>
          </div>
        }
      />
    </div>
  );
}

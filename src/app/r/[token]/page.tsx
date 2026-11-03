import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ReportView } from "@/components/ReportView";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Informe del inmueble", robots: { index: false, follow: false } };

const HEX = /^#[0-9a-f]{6}$/i;
const TOKEN = /^[A-Za-z0-9_-]{12,40}$/;

/** Informe compartido por una agencia: su marca y su comentario firmado, con los datos verificados intactos. */
export default async function SharedReportPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!TOKEN.test(token)) notFound();
  const db = createAdminClient();
  const { data: share } = await db.from("agency_shares").select("report_id, agent_comment, agent_name, revoked_at, created_at, agencies(name, brand_color, logo_url, contact_email, contact_phone, website)").eq("token", token).maybeSingle();
  if (!share || share.revoked_at) notFound();
  const { data: r } = await db.from("reports").select("id, kind, input, summary, sections, created_at, properties(ref_catastral, address, year_built, built_m2, use, floor, door)").eq("id", share.report_id).maybeSingle();
  if (!r) notFound();
  await db.rpc("share_viewed", { p_token: token });
  const ag = (Array.isArray(share.agencies) ? share.agencies[0] : share.agencies) as { name: string; brand_color: string; logo_url: string | null; contact_email: string | null; contact_phone: string | null; website: string | null };
  const brand = HEX.test(ag.brand_color) ? ag.brand_color : undefined;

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
        </div>
      </div>
      <ReportView
        r={r}
        signedIn={false}
        shared
        before={
          <div className="stack" style={{ paddingTop: 22 }}>
            {share.agent_comment && (
              <div className="card agent-note">
                <div className="eyebrow">Comentario de {share.agent_name || ag.name} · {new Date(share.created_at).toLocaleDateString("es-ES")}</div>
                <p style={{ margin: "6px 0 0", whiteSpace: "pre-wrap" }}>{share.agent_comment}</p>
                <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Opinión de la agencia. No forma parte de los datos verificados.</div>
              </div>
            )}
            <p className="muted" style={{ margin: 0, fontSize: 13 }}>Datos públicos oficiales recopilados por Urbalens, con la fuente de cada uno. La agencia no puede modificarlos.</p>
          </div>
        }
      />
    </div>
  );
}

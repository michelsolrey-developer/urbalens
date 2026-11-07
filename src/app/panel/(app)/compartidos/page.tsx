import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import { PageTitle } from "@/components/panel/AppChrome";
import { EmptyState } from "@/components/panel/States";
import { IcShare } from "@/components/panel/Icons";
import { CopyField } from "@/components/panel/CopyField";
import { revokeShareAction } from "@/app/panel/actions";
import { headers } from "next/headers";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Shared reports" : "Informes compartidos", robots: { index: false } };
}

type S = { id: string; token: string; asset_id: string; agent_name: string | null; views: number; revoked_at: string | null; created_at: string; agency_assets: { title: string | null; address: string | null; ref_catastral: string | null } | null };

export default async function SharesPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const m = await requireMembership("/panel/compartidos");
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const showRevoked = sp.ver === "todos";
  let q = createAdminClient().from("agency_shares").select("id, token, asset_id, agent_name, views, revoked_at, created_at, agency_assets(title, address, ref_catastral)").eq("agency_id", m.agency.id).order("created_at", { ascending: false }).limit(300);
  if (!showRevoked) q = q.is("revoked_at", null);
  const { data } = await q;
  const rows = (data ?? []) as unknown as S[];
  const h = await headers();
  const base = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const views = rows.filter((r) => !r.revoked_at).reduce((s, r) => s + r.views, 0);

  return (
    <>
      <PageTitle title={t("Informes compartidos", "Shared reports")} sub={t("Enlaces con tu marca que has enviado a compradores e inquilinos, y cuántas veces se han abierto.", "Branded links you have sent to buyers and tenants, and how many times they have been opened.")} actions={<Link className="btn ghost" href={showRevoked ? "/panel/compartidos" : "/panel/compartidos?ver=todos"}>{showRevoked ? t("Solo activos", "Active only") : t("Ver también los revocados", "Also show revoked")}</Link>} />
      {rows.length === 0 ? (
        <EmptyState icon={<IcShare size={24} />} title={t("Aún no has compartido ningún informe", "You haven't shared any report yet")} text={t("Desde la ficha de un inmueble puedes crear un enlace con tu marca para enviarlo a compradores e inquilinos. Aquí verás cuántas veces lo abren.", "From a property file you can create a branded link to send to buyers and tenants. You'll see here how often it's opened.")} actions={[[t("Ir a la cartera", "Go to portfolio"), "/panel/inmuebles"]]} />
      ) : (
        <>
          <p className="muted" style={{ margin: "0 0 12px" }}>{t(`${rows.filter((r) => !r.revoked_at).length} enlaces activos · ${views} visitas en total`, `${rows.filter((r) => !r.revoked_at).length} active links · ${views} views in total`)}</p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>{t("Inmueble", "Property")}</th><th>{t("Enlace", "Link")}</th><th>{t("Visitas", "Views")}</th><th>{t("Creado", "Created")}</th><th /></tr></thead>
              <tbody>{rows.map((r) => {
                const a = r.agency_assets;
                return (
                  <tr key={r.id} style={r.revoked_at ? { opacity: 0.55 } : undefined}>
                    <td><Link className="addr" href={`/panel/inmuebles/${r.asset_id}`}>{a?.title || a?.address || a?.ref_catastral || t("Inmueble", "Property")}</Link>{r.agent_name && <div className="muted t-13">{t("Firmado por", "Signed by")} {r.agent_name}</div>}</td>
                    <td style={{ minWidth: 220 }}>{r.revoked_at ? <span className="chip"><i />{t("Revocado", "Revoked")}</span> : <CopyField value={`${base}/r/${r.token}`} />}</td>
                    <td className="num">{r.views}</td>
                    <td>{new Date(r.created_at).toLocaleDateString(locale(lang), { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/Madrid" })}</td>
                    <td>{!r.revoked_at && <form action={revokeShareAction}><input type="hidden" name="id" value={r.id} /><input type="hidden" name="asset_id" value={r.asset_id} /><button className="btn ghost sm" type="submit">{t("Revocar", "Revoke")}</button></form>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}

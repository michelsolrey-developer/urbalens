import { getLang, lredirect } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser } from "@/lib/agency/service";
import { AGENCY_ONLY, claimAccountType, reportsLeft } from "@/lib/accounts";
import { FREE_REPORTS } from "@/lib/accounts-core";
import type { ReportSummary } from "@/lib/report/types";
import { readableAddress } from "@/lib/report/address";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "My account" : "Mi cuenta", robots: { index: false } };
}

/** Área del particular: sus informes y lo que le queda de la cuenta de prueba. */
export default async function AccountPage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  const user = await currentUser();
  if (!user) return lredirect("/login?next=/cuenta");
  if ((await claimAccountType(user.id, "particular")) === "agencia") return lredirect("/panel");
  const { aviso } = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const db = createAdminClient();
  const [left, { data: reports }] = await Promise.all([
    reportsLeft(user.id),
    db.from("reports").select("id, created_at, unlocked_at, summary, properties(address, ref_catastral)").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
  ]);

  return (
    <div className="wrap" style={{ paddingBottom: 56 }}>
      {aviso === "particular" && <div className="card acc-notice" role="status">{tr(AGENCY_ONLY, lang)}</div>}
      <section className="hero" style={{ paddingBlock: "40px 18px" }}>
        <div className="eyebrow">{t("Mi cuenta", "My account")} · {user.email}</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,56px)" }}>{t("Tus", "Your")} <em>{t("informes.", "reports.")}</em></h1>
      </section>
      <div className="acc-grid">
        <div className="card acc-plan">
          <div className="eyebrow">{t("Cuenta de prueba", "Trial account")}</div>
          <b className="num">{left} {t("de", "of")} {FREE_REPORTS}</b>
          <span className="muted">{t("informes completos disponibles", "full reports available")}</span>
          <Link className="btn acc" href="/#informe">{t("Crear un informe", "Create a report")}</Link>
          <Link href="/precios" className="muted t-13">{t("Ver planes", "See plans")}</Link>
          <form action="/auth/logout" method="post"><button type="submit" className="as-link" style={{ padding: 0 }}>{t("Salir", "Log out")}</button></form>
        </div>
        <div className="acc-list">
          {reports?.length ? reports.map((r) => {
            const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { address: string | null; ref_catastral: string } | null;
            const s = r.summary as ReportSummary | null;
            return (
              <Link key={r.id} href={`/informe/${r.id}`} className="card acc-item">
                <div>
                  <b>{p?.address ? readableAddress(p.address, lang).line : p?.ref_catastral ?? t("Informe", "Report")}</b>
                  <span className="muted">{t("Datos del", "Data from")} {new Date(r.created_at).toLocaleDateString(locale(lang))} · {r.unlocked_at ? t("Completo", "Full") : t("Vista previa", "Preview")}</span>
                </div>
                {s && <span className="acc-lights"><i className="r">{s.red}</i><i className="a">{s.amber}</i><i className="g">{s.green}</i></span>}
              </Link>
            );
          }) : (
            <div className="card acc-empty"><p style={{ margin: 0 }}>{t("Aún no has creado ningún informe.", "You haven't created any reports yet.")}</p><Link className="btn acc" href="/#informe">{t("Crear el primero", "Create your first")}</Link></div>
          )}
        </div>
      </div>
    </div>
  );
}

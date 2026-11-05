import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { ContactsImportForm, FeedForm } from "@/components/panel/CrmForms";
import { PanelShell } from "@/components/panel/PanelShell";
import { ImportForm } from "@/components/panel/Forms";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Import from CRM" : "Importar del CRM", robots: { index: false } };
}

export default async function ImportPage() {
  const m = await requireMembership("/panel/importar");
  const lang = await getLang();
  const t = makeT(lang);
  const { data: ag } = await createAdminClient().from("agencies").select("feed_url, feed_synced_at, feed_error").eq("id", m.agency.id).single();
  return (
    <PanelShell m={m} current="/panel/importar">
      <div style={{ maxWidth: 900 }} className="stack">
        <p className="lead" style={{ margin: 0 }}>{t("Exporta tu cartera desde el CRM (Inmovilla, Witei, Mobilia, Idealista Tools, una hoja de cálculo…) en CSV. Reconocemos las columnas en castellano, catalán o inglés.", "Export your portfolio from the CRM (Inmovilla, Witei, Mobilia, Idealista Tools, a spreadsheet…) as CSV. We recognise columns in Spanish, Catalan or English.")}</p>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("Basta con", "All you need is the")} <b>{t("dirección", "address")}</b> {t("o", "or the")} <b>{t("referencia catastral", "cadastral reference")}</b>. {t("Opcionales: referencia del CRM, planta, puerta, operación, precio y m². Para sincronizar de forma automática, conecta el feed XML de tu CRM o usa la", "Optional: CRM reference, floor, door, transaction, price and m². To sync automatically, connect your CRM's XML feed or use the")} <Link href="/panel/ajustes/marca#api">API</Link> {t("(inmuebles, contactos y oportunidades).", "(properties, contacts and opportunities).")}</p>
        <FeedForm url={ag?.feed_url ?? null} syncedAt={ag?.feed_synced_at ?? null} error={ag?.feed_error ?? null} />
        <h2 style={{ margin: "8px 0 0" }}>{t("Inmuebles por CSV", "Properties by CSV")}</h2>
        <ImportForm />
        <ContactsImportForm />
      </div>
    </PanelShell>
  );
}

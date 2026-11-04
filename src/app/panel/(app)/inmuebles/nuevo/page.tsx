import type { Metadata } from "next";
import { requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { AssetForm } from "@/components/panel/Forms";
import { getLang } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Add property" : "Añadir inmueble", robots: { index: false } };
}

export default async function NewAssetPage() {
  const m = await requireMembership("/panel/inmuebles/nuevo");
  return (
    <PanelShell m={m} current="/panel/inmuebles/nuevo">
      <div style={{ maxWidth: 820 }}>
        <AssetForm />
      </div>
    </PanelShell>
  );
}

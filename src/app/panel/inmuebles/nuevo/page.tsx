import type { Metadata } from "next";
import { requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { AssetForm } from "@/components/panel/Forms";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Añadir inmueble", robots: { index: false } };

export default async function NewAssetPage() {
  const m = await requireMembership("/panel/inmuebles/nuevo");
  return (
    <PanelShell m={m} current="/panel/inmuebles/nuevo">
      <div style={{ maxWidth: 820 }}>
        <p className="lead">Con la dirección o la referencia catastral generamos el informe del inmueble y abrimos su expediente.</p>
        <AssetForm />
      </div>
    </PanelShell>
  );
}

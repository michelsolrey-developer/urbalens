import type { Metadata } from "next";
import { requireMembership } from "@/lib/agency/service";
import { PanelShell } from "@/components/panel/PanelShell";
import { QuickIntake } from "@/components/panel/QuickIntake";
import { getLang } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "New" : "Nuevo", robots: { index: false } };
}

/** Alta rápida desde cualquier canal: llamada, visita a la oficina o consulta de un portal. */
export default async function NewPage() {
  const m = await requireMembership("/panel/nuevo");
  return (
    <PanelShell m={m} current="/panel/nuevo">
      <div className="qi-wrap"><QuickIntake /></div>
    </PanelShell>
  );
}

import type { Metadata } from "next";
import { canManage, requireMembership } from "@/lib/agency/service";
import { rulesView } from "@/lib/agency/decision";
import { PanelShell } from "@/components/panel/PanelShell";
import { RulesBoard } from "@/components/panel/RulesBoard";
import { getLang } from "@/i18n/server";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "AI rules" : "Reglas de la IA", robots: { index: false } };
}

/** Ajustes · Reglas de la IA: qué hace sola cada IA, qué propone y qué decide siempre una persona. */
export default async function RulesPage() {
  const m = await requireMembership("/panel/ajustes/reglas");
  const blocks = await rulesView(m.agency.id);
  return (
    <PanelShell m={m} current="/panel/ajustes/reglas" back>
      <RulesBoard blocks={blocks} canEdit={canManage(m)} />
    </PanelShell>
  );
}

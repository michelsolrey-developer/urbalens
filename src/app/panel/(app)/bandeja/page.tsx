import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/PanelShell";
import { CaseBoard, type CaseRow } from "@/components/panel/CaseBoard";
import { requireMembership } from "@/lib/agency/service";
import { LiveRefresh } from "@/components/panel/LiveRefresh";
import { liveAgency } from "@/lib/agency/live";
import { caseBoard, inbox } from "@/lib/messaging/service";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Inbox" : "Bandeja", robots: { index: false } };
}

export default async function InboxPage() {
  const m = await requireMembership("/panel/bandeja");
  const t = makeT(await getLang());
  const [{ rows }, closedRows] = await Promise.all([caseBoard(m.agency.id), inbox(m.agency.id, "cerradas")]);
  const closed: CaseRow[] = closedRows.map((r) => ({ ...r, state: { bucket: "cerrado", label: t("Cerrado", "Closed"), tone: "" } }));

  return (
    <PanelShell
      m={m}
      current="/panel/bandeja"
      title={t("Bandeja", "Inbox")}
      sub={t("El Gestor IA atiende a inquilinos, propietarios y proveedores. Aquí ves lo que necesita a una persona.", "The AI manager handles tenants, owners and suppliers. Here you see what needs a person.")}
    >
      <LiveRefresh agencyId={liveAgency(m.agency.id)} kinds={["caso"]} />
      <CaseBoard rows={rows} closed={closed} />
    </PanelShell>
  );
}

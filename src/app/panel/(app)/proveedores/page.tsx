import type { Metadata } from "next";
import { PanelShell } from "@/components/panel/PanelShell";
import { SupplierBoard, type SupplierRow } from "@/components/panel/SupplierBoard";
import { requireMembership } from "@/lib/agency/service";
import { can } from "@/lib/agency/roles-core";
import { listSuppliers } from "@/lib/messaging/service";
import { TRADES } from "@/lib/messaging/messaging-core";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Suppliers" : "Proveedores", robots: { index: false } };
}

export default async function SuppliersPage() {
  const m = await requireMembership("/panel/proveedores");
  const t = makeT(await getLang());
  const rows = (await listSuppliers(m.agency.id)) as SupplierRow[];
  const active = rows.filter((r) => r.active);
  const covered = new Set(active.flatMap((r) => r.trades)).size;
  const jobs = rows.reduce((s, r) => s + (r.jobs_done ?? 0), 0);

  return (
    <PanelShell
      m={m}
      current="/panel/proveedores"
      title={t("Proveedores", "Suppliers")}
      sub={t("Los profesionales a los que encargas las reparaciones. Nunca ven el teléfono del inquilino ni del propietario: todo pasa por Urbalens.", "The professionals you send repairs to. They never see the tenant's or owner's phone: everything goes through Urbalens.")}
    >
      {rows.length > 0 && (
        <ul className="cap-stats" style={{ marginBottom: 20 }}>
          <li><b>{active.length}</b><span>{t("activos", "active")}</span></li>
          <li><b>{covered}</b><span>{t(`de ${Object.keys(TRADES).length} oficios cubiertos`, `of ${Object.keys(TRADES).length} trades covered`)}</span></li>
          <li><b>{jobs}</b><span>{t("trabajos hechos", "jobs done")}</span></li>
        </ul>
      )}
      <SupplierBoard rows={rows} trades={{ ...TRADES }} canWrite={can(m.role, "escribir")} />
    </PanelShell>
  );
}

import { Suspense } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import { AppChrome } from "@/components/panel/AppChrome";

export const dynamic = "force-dynamic";

/** Armazón común del panel de la agencia. Las páginas comprueban también la pertenencia (la caché evita repetir consultas). */
export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const m = await requireMembership("/panel");
  const db = createAdminClient();
  const count = async (f?: (q: ReturnType<typeof base>) => ReturnType<typeof base>) => (await (f ? f(base()) : base())).count ?? 0;
  const base = () => db.from("agency_assets").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id);
  const [assets, red, pending] = await Promise.all([
    count(),
    count((q) => q.eq("alert_level", "red")),
    count((q) => q.in("report_status", ["pendiente", "generando"])),
  ]);
  return (
    <Suspense>
      <AppChrome agency={m.agency} user={{ email: m.email, role: m.role }} counts={{ assets, red, pending }}>{children}</AppChrome>
    </Suspense>
  );
}

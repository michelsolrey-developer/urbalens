import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import { DOC_LABEL, type Alert, type DocKind } from "@/lib/agency/alerts";
import { Dashboard, MONTHS_SHORT, type DashboardData } from "@/components/panel/Dashboard";
import { ProcessQueue } from "@/components/panel/ProcessQueue";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vista general", robots: { index: false } };

type A = { id: string; title: string | null; address: string | null; ref_catastral: string | null; report_status: string; alert_level: string; alerts: Alert[]; created_at: string; updated_at: string };

function when(iso: string) {
  const d = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (d < 1) return "ahora";
  if (d < 60) return `hace ${d} min`;
  if (d < 1440) return `hace ${Math.round(d / 60)} h`;
  if (d < 2880) return "ayer";
  return new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" });
}

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const m = await requireMembership("/panel");
  const sp = await searchParams;
  const now = new Date();
  const [yy, mm] = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes!.split("-").map(Number) : [now.getFullYear(), now.getMonth() + 1];
  const year = yy, month = Math.min(11, Math.max(0, mm - 1));
  const from = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const toD = new Date(Date.UTC(year, month + 1, 1));
  const to = toD.toISOString().slice(0, 10);

  const db = createAdminClient();
  const [{ data: assets }, { data: docs }, { data: shares }] = await Promise.all([
    db.from("agency_assets").select("id, title, address, ref_catastral, report_status, alert_level, alerts, created_at, updated_at").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(2000),
    db.from("agency_documents").select("asset_id, kind, expires_at, created_at").eq("agency_id", m.agency.id).gte("expires_at", from).lt("expires_at", to).order("created_at", { ascending: false }),
    db.from("agency_shares").select("views").eq("agency_id", m.agency.id).is("revoked_at", null),
  ]);
  const list = (assets ?? []) as A[];
  const name = (a: A) => a.title || a.address || a.ref_catastral || "Inmueble";
  const byId = new Map(list.map((a) => [a.id, a]));

  // Tareas: primero lo bloqueante, una por inmueble y como máximo seis.
  const tasks: DashboardData["tasks"] = [];
  for (const level of ["red", "amber"] as const) {
    for (const a of list) {
      if (tasks.length >= 6) break;
      const al = a.alerts.find((x) => x.level === level);
      if (!al || tasks.some((t) => t.assetId === a.id)) continue;
      const kind = al.code.startsWith("falta-") ? "falta" : /^(caduca|caducado)-/.test(al.code) ? "caduca" : al.code.startsWith("informe") ? "informe" : "otro";
      tasks.push({ assetId: a.id, address: name(a), level, text: al.text.split(". ")[0].replace(/\.$/, ""), kind });
    }
  }

  // Calendario: el documento más reciente de cada tipo por inmueble.
  const seen = new Set<string>();
  const days: DashboardData["month"]["days"] = {};
  for (const d of docs ?? []) {
    const k = `${d.asset_id}:${d.kind}`;
    if (seen.has(k) || !d.expires_at || !byId.has(d.asset_id)) continue;
    seen.add(k);
    const day = Number(String(d.expires_at).slice(8, 10));
    const slot = (days[day] ??= { count: 0, items: [] });
    slot.count++;
    slot.items.push({ assetId: d.asset_id, label: `${DOC_LABEL[d.kind as DocKind] ?? d.kind} · ${name(byId.get(d.asset_id)!)}` });
  }

  // Altas por mes, últimos 12 meses.
  const perMonth: DashboardData["perMonth"] = [];
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    perMonth.push({ label: MONTHS_SHORT[d.getMonth()], value: list.filter((a) => a.created_at.slice(0, 7) === key).length });
  }

  const levels = { red: 0, amber: 0, green: 0, unknown: 0 };
  for (const a of list) levels[(a.alert_level in levels ? a.alert_level : "unknown") as keyof typeof levels]++;
  const pending = list.filter((a) => a.report_status === "pendiente" || a.report_status === "generando").length;

  const data: DashboardData = {
    totals: {
      assets: list.length,
      complete: list.filter((a) => a.report_status === "listo" && !a.alerts.some((x) => x.code.startsWith("falta-"))).length,
      red: levels.red,
      expiring: list.filter((a) => a.alerts.some((x) => /^(caduca|caducado)-/.test(x.code))).length,
      missing: list.filter((a) => a.alerts.some((x) => x.code.startsWith("falta-"))).length,
      views: (shares ?? []).reduce((s, x) => s + (x.views ?? 0), 0),
      shares: shares?.length ?? 0,
      pending,
    },
    tasks,
    month: { year, month, days },
    perMonth,
    levels,
    recent: list.slice(0, 5).map((a) => ({ id: a.id, address: name(a), status: a.report_status, level: a.alert_level, when: when(a.updated_at) })),
  };

  return (
    <>
      <ProcessQueue pending={pending} />
      <Dashboard d={data} name={(m.email ?? "").split("@")[0]} />
    </>
  );
}

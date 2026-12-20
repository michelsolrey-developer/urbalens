import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import { DOC_LABEL, type Alert, type DocKind } from "@/lib/agency/alerts";
import { Dashboard, MONTHS_SHORT, type DashboardData } from "@/components/panel/Dashboard";
import { ProcessQueue } from "@/components/panel/ProcessQueue";
import { LiveRefresh } from "@/components/panel/LiveRefresh";
import { liveAgency } from "@/lib/agency/live";
import { buildApprovals, buildWorking } from "@/lib/agency/overview-core";
import { overviewAnalytics } from "@/lib/agency/analytics";
import { madridDay, madridDayStartIso, madridMonth, madridMonthsBack } from "@/lib/time";
import { getLang } from "@/i18n/server";
import { locale, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { firstName, isComplete } from "@/lib/agency/analytics-core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Overview" : "Vista general", robots: { index: false } };
}

type A = { id: string; title: string | null; address: string | null; ref_catastral: string | null; report_status: string; alert_level: string; alerts: Alert[]; created_at: string; updated_at: string };

function when(iso: string, lang: Lang) {
  const en = lang === "en";
  const d = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (d < 1) return en ? "just now" : "ahora";
  if (d < 60) return en ? `${d} min ago` : `hace ${d} min`;
  if (d < 1440) return en ? `${Math.round(d / 60)} h ago` : `hace ${Math.round(d / 60)} h`;
  if (d < 2880) return en ? "yesterday" : "ayer";
  return new Date(iso).toLocaleDateString(locale(lang), { day: "numeric", month: "short", timeZone: "Europe/Madrid" });
}

export default async function OverviewPage({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const m = await requireMembership("/panel");
  const lang = await getLang();
  const en = lang === "en";
  const sp = await searchParams;
  const now = new Date();
  // Mes en hora de Madrid (el servidor va en UTC).
  const [yy, mm] = (/^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : madridMonth(now)).split("-").map(Number);
  const year = yy, month = Math.min(11, Math.max(0, mm - 1));
  const from = `${year}-${String(month + 1).padStart(2, "0")}-01`;
  const toD = new Date(Date.UTC(year, month + 1, 1));
  const to = toD.toISOString().slice(0, 10);

  const db = createAdminClient();
  const anaP = overviewAnalytics(m.agency.id, now);
  const [{ data: assets }, { data: docs }, { data: shares }, { data: agenda }, { data: openContracts }, { data: reviewDocs }, { data: rejections }, { data: recentFiles }, { data: agentRuns }] = await Promise.all([
    db.from("agency_assets").select("id, title, address, ref_catastral, report_status, alert_level, alerts, created_at, updated_at, listing_generated:listing->>generated_at, listing_approved:listing->>approved_at, listing_warnings:listing->warnings").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(2000),
    db.from("agency_documents").select("asset_id, kind, expires_at, created_at").eq("agency_id", m.agency.id).gte("expires_at", from).lt("expires_at", to).order("created_at", { ascending: false }),
    db.from("agency_shares").select("views").eq("agency_id", m.agency.id).is("revoked_at", null),
    // Agenda: visitas y tareas programadas del mes (las del equipo; lo hecho no aparece).
    db.from("agency_activities").select("id, kind, body, due_at, asset_id, contact_id").eq("agency_id", m.agency.id).is("done_at", null).gte("due_at", madridDayStartIso(from)).lt("due_at", madridDayStartIso(to)).order("due_at"),
    db.from("agency_contracts").select("id, asset_id, kind, generated_at, updated_at").eq("agency_id", m.agency.id).eq("status", "borrador").not("body", "is", null),
    db.from("agency_documents").select("id, asset_id, kind, created_at").eq("agency_id", m.agency.id).eq("needs_review", true).is("reviewed_at", null),
    // Documentos rechazados por el agente (última semana) y archivos subidos en la última hora (lo que se está leyendo).
    db.from("agency_activities").select("id, asset_id, body, created_at").eq("agency_id", m.agency.id).like("body", "Documento rechazado%").gte("created_at", new Date(now.getTime() - 7 * 86_400_000).toISOString()).order("created_at", { ascending: false }).limit(20),
    db.from("agency_files").select("asset_id, name, status, created_at").eq("agency_id", m.agency.id).not("asset_id", "is", null).neq("category", "foto").gte("created_at", new Date(now.getTime() - 3600_000).toISOString()).limit(200),
    db.from("agency_agent_runs").select("id, agent_kind, action, decision, created_at, asset_id, recipient, agency_contacts(full_name)").eq("agency_id", m.agency.id).eq("status", "propuesta").order("created_at", { ascending: false }).limit(20)
  ]);
  const list = (assets ?? []) as A[];
  const name = (a: A) => a.title || a.address || a.ref_catastral || (en ? "Property" : "Inmueble");
  const byId = new Map(list.map((a) => [a.id, a]));

  // Tareas: primero lo bloqueante, una por inmueble y como máximo seis.
  const tasks: DashboardData["tasks"] = [];
  for (const level of ["red", "amber"] as const) {
    for (const a of list) {
      if (tasks.length >= 6) break;
      const al = a.alerts.find((x) => x.level === level);
      if (!al || tasks.some((t) => t.assetId === a.id)) continue;
      const kind = al.code.startsWith("falta-") ? "falta" : /^(caduca|caducado)-/.test(al.code) ? "caduca" : al.code.startsWith("informe") ? "informe" : "otro";
      tasks.push({ assetId: a.id, address: name(a), level, text: tr(al.text, lang).split(". ")[0].replace(/\.$/, ""), kind });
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
    slot.items.push({ href: `/panel/inmuebles/${d.asset_id}`, kind: "caducidad", label: `${en ? "Expires:" : "Caduca"} ${(en ? tr(DOC_LABEL[d.kind as DocKind] ?? d.kind, lang) : (DOC_LABEL[d.kind as DocKind] ?? d.kind).toLowerCase())} · ${name(byId.get(d.asset_id)!)}` });
  }
  for (const t of agenda ?? []) {
    const local = new Date(t.due_at as string).toLocaleString("sv-SE", { timeZone: "Europe/Madrid" });
    const dayN = Number(local.slice(8, 10));
    const slot = (days[dayN] ??= { count: 0, items: [] });
    slot.count++;
    const where = t.asset_id && byId.has(t.asset_id) ? ` · ${name(byId.get(t.asset_id)!)}` : "";
    slot.items.push({ href: t.asset_id ? `/panel/inmuebles/${t.asset_id}${t.kind === "visita" ? "?vista=preparar" : ""}` : t.contact_id ? `/panel/contactos/${t.contact_id}` : "/panel", kind: "agenda", label: `${t.kind === "visita" ? (en ? "Viewing" : "Visita") : (en ? "Task" : "Tarea")} ${local.slice(11, 16)} · ${t.body.slice(0, 60)}${where}` });
  }

  // Lo que han preparado los agentes de IA y espera revisión, resumido por inmueble.
  const pendingBy = new Map<string, number>();
  const bump = (id: string | null) => { if (id && byId.has(id)) pendingBy.set(id, (pendingBy.get(id) ?? 0) + 1); };
  const listingsPending = ((assets ?? []) as (A & { listing_generated: string | null; listing_approved: string | null })[]).filter((a) => a.listing_generated && !a.listing_approved);
  listingsPending.forEach((a) => bump(a.id));
  (openContracts ?? []).forEach((c) => bump(c.asset_id));
  (reviewDocs ?? []).forEach((d) => bump(d.asset_id));
  const reviews: DashboardData["reviews"] = {
    anuncios: listingsPending.length, contratos: openContracts?.length ?? 0, documentos: reviewDocs?.length ?? 0,
    assets: [...pendingBy.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, count]) => ({ id, address: name(byId.get(id)!), count })),
  };

  // Altas por mes, últimos 12 meses.
  const perMonth: DashboardData["perMonth"] = [];
  const byMonth = new Map<string, number>();
  for (const a of list) { const k = madridMonth(a.created_at); byMonth.set(k, (byMonth.get(k) ?? 0) + 1); }
  for (const x of madridMonthsBack(12, now)) perMonth.push({ label: MONTHS_SHORT[x.month], value: byMonth.get(x.key) ?? 0 });

  // Lo que espera a una persona y lo que los agentes están haciendo ahora.
  const refs = new Map(list.map((a) => [a.id, { id: a.id, label: name(a) }]));
  const allApprovals = buildApprovals({
    assets: refs,
    listings: (listingsPending as unknown as (A & { listing_generated: string; listing_warnings: string[] | null })[]).map((a) => ({ asset_id: a.id, generated_at: a.listing_generated, warnings: a.listing_warnings ?? [] })),
    contracts: (openContracts ?? []).map((c) => ({ id: c.id, asset_id: c.asset_id, kind: c.kind, generated_at: c.generated_at, updated_at: c.updated_at })),
    docs: (reviewDocs ?? []).map((d) => ({ id: d.id, asset_id: d.asset_id, label: DOC_LABEL[d.kind as DocKind] ?? d.kind, created_at: d.created_at })),
    rejections: rejections ?? [],
  }, now);
  // Propuestas del agente de interesados (respuestas por aprobar), junto a las demás.
  const ACT: Record<string, string> = { pedir_documentos: "Pedir documentos", no_encaja: "No encaja", proponer_visita: "Proponer visita", revisar: "Revisar", recordar_propietario: "Recordatorio de documentos", recordar_administrador: "Recordatorio al administrador", tras_visita: "Tras la visita", retomar: "Retomar" };
  const AGENT: Record<string, string> = { interesados: "Agente de interesados", documentacion: "Agente de documentación", seguimiento: "Agente de seguimiento" };
  for (const r of agentRuns ?? []) {
    const who = ((Array.isArray(r.agency_contacts) ? r.agency_contacts[0] : r.agency_contacts) as { full_name: string } | null)?.full_name ?? r.recipient ?? "Interesado";
    const href = `/panel/agentes/${r.agent_kind}?v=propuestas`;
    allApprovals.push({ key: `run:${r.id}`, kind: "interesado", level: r.action === "revisar" ? "red" : "amber", assetId: r.asset_id ?? "", asset: r.asset_id ? refs.get(r.asset_id)?.label ?? "" : "", title: `${ACT[r.action] ?? r.action}: ${who}`, text: r.decision, agent: AGENT[r.agent_kind] ?? "Agente", at: r.created_at, review: href, primary: { label: r.action === "revisar" ? "Revisar" : "Revisar y enviar", href } });
  }
  allApprovals.sort((a, b) => b.at.localeCompare(a.at));
  const working = buildWorking({
    assets: refs,
    reports: list.filter((a) => a.report_status === "pendiente" || a.report_status === "generando").map((a) => ({ id: a.id, status: a.report_status })),
    files: (recentFiles ?? []) as { asset_id: string; name: string; status: string; created_at: string }[],
  }, now);

  const levels = { red: 0, amber: 0, green: 0, unknown: 0 };
  for (const a of list) levels[(a.alert_level in levels ? a.alert_level : "unknown") as keyof typeof levels]++;
  const pending = list.filter((a) => a.report_status === "pendiente" || a.report_status === "generando").length;

  const data: DashboardData = {
    totals: {
      assets: list.length,
      complete: list.filter(isComplete).length,
      red: levels.red,
      expiring: list.filter((a) => a.alerts.some((x) => /^(caduca|caducado)-/.test(x.code))).length,
      missing: list.filter((a) => a.alerts.some((x) => x.code.startsWith("falta-"))).length,
      views: (shares ?? []).reduce((s, x) => s + (x.views ?? 0), 0),
      shares: shares?.length ?? 0,
      pending,
    },
    tasks,
    reviews,
    approvals: allApprovals.slice(0, 5),
    approvalsTotal: allApprovals.length,
    working: working.slice(0, 4),
    month: { year, month, days, today: madridDay(now) },
    perMonth,
    levels,
    ana: await anaP,
    recent: list.slice(0, 5).map((a) => ({ id: a.id, address: name(a), status: a.report_status, level: a.alert_level, when: when(a.updated_at, lang) })),
  };

  return (
    <>
      <LiveRefresh agencyId={liveAgency(m.agency.id)} />
      <Dashboard d={data} name={firstName(m.email)} lang={lang} notice={<ProcessQueue pending={pending} />} />
    </>
  );
}

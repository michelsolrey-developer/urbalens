import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Membership } from "./service";
import { aging, aiWork, assetsPerMonth, clientsPerMonth, daysToListing, funnel, lostReasons, monthsBack, readiness, teamStats, type AiTaskKey, type ReadyAsset } from "./analytics-core";

export type AnaFilters = { months: 3 | 6 | 12; op: "todas" | "venta" | "alquiler"; agent: string | null };

export function parseFilters(sp: { periodo?: string; op?: string; agente?: string }): AnaFilters {
  const months = sp.periodo === "3" ? 3 : sp.periodo === "12" ? 12 : 6;
  const op = sp.op === "venta" || sp.op === "alquiler" ? sp.op : "todas";
  const agent = sp.agente && /^[0-9a-f-]{36}$/i.test(sp.agente) ? sp.agente : null;
  return { months, op, agent };
}

// Comprar → venta, alquilar → alquiler; la captación de propietarios vale para las dos.
const leadMatchesOp = (kind: string, op: AnaFilters["op"]) => op === "todas" || kind === "propietario" || (op === "venta" ? kind === "comprador" : kind === "inquilino");
const assetMatchesOp = (operation: string | null, op: AnaFilters["op"]) => op === "todas" || (op === "alquiler" ? (operation ?? "").startsWith("alquiler") : !(operation ?? "").startsWith("alquiler"));

type Lead = { id: string; kind: string; status: string; stage_changed_at: string | null; created_at: string; updated_at: string; lost_reason: string | null; assigned_to: string | null };
type Asset = ReadyAsset & { id: string; created_at: string; operation: string | null; agent_id: string | null; listing_approved: string | null };

/** Lo que muestra la Vista general: foto actual del pipeline, clientes de los últimos 12 meses y expedientes. */
export async function overviewAnalytics(agencyId: string, now = new Date()) {
  const db = createAdminClient();
  const months = monthsBack(12, now);
  const since = new Date(Date.UTC(Number(months[0].key.slice(0, 4)), Number(months[0].key.slice(5)) - 1, 1) - 86_400_000).toISOString();
  const [{ data: leads }, { data: contacts }, { data: assets }] = await Promise.all([
    db.from("agency_leads").select("id, status, stage_changed_at, created_at, updated_at").eq("agency_id", agencyId).in("status", ["nuevo", "contactado", "visita", "oferta"]).limit(5000),
    db.from("agency_contacts").select("created_at, roles").eq("agency_id", agencyId).gte("created_at", since).limit(10000),
    db.from("agency_assets").select("report_status, alerts").eq("agency_id", agencyId).limit(5000),
  ]);
  return {
    aging: aging(leads ?? [], now),
    clients: clientsPerMonth(contacts ?? [], months),
    ready: readiness((assets ?? []) as ReadyAsset[]),
  };
}

/** Todo lo de la sección Analítica, con los filtros de periodo, operación y agente. */
export async function fullAnalytics(m: Membership, f: AnaFilters, now = new Date()) {
  const db = createAdminClient();
  const id = m.agency.id;
  const months = monthsBack(f.months, now);
  const start = new Date(Date.UTC(Number(months[0].key.slice(0, 4)), Number(months[0].key.slice(5)) - 1, 1) - 86_400_000).toISOString();
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const head = { count: "exact" as const, head: true };

  const [leadsR, contactsR, assetsR, membersR, actsR, historyR, ai] = await Promise.all([
    db.from("agency_leads").select("id, kind, status, stage_changed_at, created_at, updated_at, lost_reason, assigned_to").eq("agency_id", id).limit(10000),
    db.from("agency_contacts").select("created_at, roles").eq("agency_id", id).gte("created_at", start).limit(10000),
    db.from("agency_assets").select("id, created_at, operation, agent_id, report_status, alerts, listing_approved:listing->>approved_at").eq("agency_id", id).limit(5000),
    db.from("agency_members").select("user_id").eq("agency_id", id),
    db.from("agency_activities").select("created_by, kind, actor, due_at, done_at").eq("agency_id", id).eq("actor", "persona").gte("created_at", start).limit(20000),
    db.from("agency_lead_stages").select("lead_id, to_status").eq("agency_id", id).gte("changed_at", start).limit(20000),
    Promise.all([
      count(db.from("agency_assets").select("id", head).eq("agency_id", id).eq("report_status", "listo").gte("created_at", start)),
      count(db.from("agency_files").select("id", head).eq("agency_id", id).eq("status", "leido").gte("created_at", start)),
      count(db.from("agency_files").select("id", head).eq("agency_id", id).eq("category", "foto").not("ai_description", "is", null).gte("created_at", start)),
      count(db.from("agency_activities").select("id", head).eq("agency_id", id).eq("actor", "ia").eq("section", "anuncio").gte("created_at", start)),
      count(db.from("agency_contracts").select("id", head).eq("agency_id", id).not("body", "is", null).gte("created_at", start)),
      count(db.from("agency_upload_links").select("id", head).eq("agency_id", id).gte("created_at", start)),
      count(db.from("agency_procedures").select("id", head).eq("agency_id", id).gte("created_at", start)),
    ]),
  ]);

  const members = await Promise.all((membersR.data ?? []).map(async (x) => {
    const { data } = await db.auth.admin.getUserById(x.user_id);
    return { user_id: x.user_id, email: data.user?.email ?? "—" };
  }));

  const allLeads = ((leadsR.data ?? []) as Lead[]).filter((l) => leadMatchesOp(l.kind, f.op) && (!f.agent || l.assigned_to === f.agent));
  const periodLeads = allLeads.filter((l) => l.created_at >= start);
  const allAssets = ((assetsR.data ?? []) as Asset[]).filter((a) => assetMatchesOp(a.operation, f.op) && (!f.agent || a.agent_id === f.agent));
  const periodAssets = allAssets.filter((a) => a.created_at >= start);
  const acts = (actsR.data ?? []).filter((a) => !f.agent || a.created_by === f.agent);

  const fun = funnel(periodLeads, historyR.data ?? []);
  const won = periodLeads.filter((l) => l.status === "ganado").length;
  const closed = won + periodLeads.filter((l) => l.status === "perdido").length;
  const [informes, documentos, fotos, anuncios, contratos, peticiones, tramites] = ai;
  const counts: Record<AiTaskKey, number> = { informes, documentos, fotos, anuncios, contratos, peticiones, tramites };

  return {
    months,
    members,
    aging: aging(allLeads, now),
    funnel: fun,
    lost: lostReasons(periodLeads),
    kpis: {
      leads: periodLeads.length,
      winRate: closed ? won / closed : null,
      won,
      assets: periodAssets.length,
    },
    clients: clientsPerMonth(contactsR.data ?? [], months),
    assetsPerMonth: assetsPerMonth(periodAssets, months),
    ready: readiness(allAssets),
    toListing: daysToListing(periodAssets),
    ai: aiWork(counts),
    team: teamStats(acts, f.agent ? members.filter((x) => x.user_id === f.agent) : members, now),
  };
}

import "server-only";
/**
 * Gestión del alquiler tras la firma: cobros, actualización de renta, incidencias con aprobación del propietario,
 * informe mensual (la IA redacta, una persona aprueba y envía) y portal del propietario.
 */
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { askClaude } from "@/lib/ai/claude";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { assertWritable, type Membership } from "./service";
import { addActivity } from "./crm";
import { audit } from "./audit-log";
import { notifyTeam } from "./selection";
import { publicUrl } from "./visits";
import { sendPlain } from "./connections";
import {
  applyUpdate, currentRent, fallbackReport, termEnd, lauTerms, monthName, needsOwnerApproval, nextUpdateDate, OPEN_INCIDENT, owed, paymentMonths, REPORT_SYSTEM, reportData, round2,
  type Incident, type IncidentStatus, type Payment, type RentalContract, type RentUpdate,
} from "./rentals-core";

const db = () => createAdminClient();
const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const PORTAL_DAYS = 365;
export const K_COLS = "id, asset_id, start_date, end_date, monthly_rent, data, status, agency_assets(id, title, address)";
const I_COLS = "id, asset_id, contract_id, title, description, reported_by, urgency, status, supplier, cost_estimate, cost_final, payer, owner_decision, created_at, updated_at, resolved_at";

export type Person = { id: string; full_name: string; email: string | null; phone: string | null };
export type KRow = RentalContract & { status: string; agency_assets: unknown };

export const where = (k: { agency_assets: unknown }) => { const a = one(k.agency_assets) as { title: string | null; address: string | null } | null; return a?.title || a?.address || "el inmueble"; };

export async function people(agencyId: string, assetIds: string[]) {
  if (!assetIds.length) return new Map<string, { owner: Person | null; tenant: Person | null }>();
  const { data } = await db().from("agency_asset_contacts").select("asset_id, role, agency_contacts(id, full_name, email, phone)").eq("agency_id", agencyId).in("asset_id", assetIds).in("role", ["propietario", "inquilino"]);
  const out = new Map<string, { owner: Person | null; tenant: Person | null }>();
  for (const r of data ?? []) {
    const cur = out.get(r.asset_id) ?? { owner: null, tenant: null };
    const c = one(r.agency_contacts) as Person | null;
    if (r.role === "propietario" && !cur.owner) cur.owner = c;
    if (r.role === "inquilino" && !cur.tenant) cur.tenant = c;
    out.set(r.asset_id, cur);
  }
  return out;
}

/* ------------------------------ Cartera de alquileres ------------------------------ */

export type RentalRow = {
  id: string; assetId: string; where: string; owner: Person | null; tenant: Person | null; rent: number | null;
  month: { status: string; due: number; paid: number } | null; owed: number; nextUpdate: string | null; end: string | null;
  openIncidents: number; awaitingOwner: number; report: { status: string } | null;
};

/** Todos los alquileres firmados de la agencia con su situación de hoy. */
export async function listRentals(agencyId: string, today = new Date()): Promise<RentalRow[]> {
  const { data: ks } = await db().from("agency_contracts").select(K_COLS).eq("agency_id", agencyId).eq("kind", "alquiler").eq("status", "firmado").order("created_at", { ascending: false }).limit(500);
  const list = (ks ?? []) as unknown as KRow[];
  if (!list.length) return [];
  const ids = list.map((k) => k.id), assets = [...new Set(list.map((k) => k.asset_id))];
  const period = `${today.toISOString().slice(0, 7)}-01`;
  const prev = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);
  const [{ data: pays }, { data: ups }, { data: incs }, { data: reps }, ppl] = await Promise.all([
    db().from("agency_rent_payments").select("contract_id, period, amount_due, amount_paid, paid_at").eq("agency_id", agencyId).in("contract_id", ids).limit(5000),
    db().from("agency_rent_updates").select("contract_id, effective_date, old_rent, new_rent, pct, index_name").eq("agency_id", agencyId).in("contract_id", ids).limit(2000),
    db().from("agency_incidents").select("asset_id, contract_id, status").eq("agency_id", agencyId).in("asset_id", assets).limit(2000),
    db().from("agency_owner_reports").select("contract_id, period, status").eq("agency_id", agencyId).in("contract_id", ids).in("period", [period, prev]).limit(2000),
    people(agencyId, assets),
  ]);
  return list.map((k) => {
    const p = (pays ?? []).filter((x) => x.contract_id === k.id) as Payment[];
    const u = (ups ?? []).filter((x) => x.contract_id === k.id) as RentUpdate[];
    const months = paymentMonths(k, p, u, today, 120);
    const inc = (incs ?? []).filter((x) => x.contract_id === k.id || (!x.contract_id && x.asset_id === k.asset_id));
    const rep = (reps ?? []).filter((x) => x.contract_id === k.id).sort((a, b) => b.period.localeCompare(a.period))[0];
    const pp = ppl.get(k.asset_id);
    return {
      id: k.id, assetId: k.asset_id, where: where(k), owner: pp?.owner ?? null, tenant: pp?.tenant ?? null, rent: currentRent(k, u, today),
      month: months[0] ? { status: months[0].status, due: months[0].due, paid: months[0].paid } : null, owed: owed(months),
      nextUpdate: nextUpdateDate(k, u, today), end: termEnd(k, today),
      openIncidents: inc.filter((x) => OPEN_INCIDENT.includes(x.status as IncidentStatus)).length, awaitingOwner: inc.filter((x) => x.status === "aprobacion").length,
      report: rep ? { status: rep.status } : null,
    };
  });
}

/** Todo lo de un alquiler: plazos, cobros, actualizaciones, incidencias, informes y portal. */
export async function rentalDetail(m: Membership, contractId: string, today = new Date()) {
  if (!/^[0-9a-f-]{36}$/i.test(contractId)) return null;
  const { data: k } = await db().from("agency_contracts").select(K_COLS).eq("id", contractId).eq("agency_id", m.agency.id).eq("kind", "alquiler").maybeSingle();
  if (!k) return null;
  const kk = k as unknown as KRow;
  const [{ data: pays }, { data: ups }, { data: incs }, { data: reps }, ppl, { data: link }, { data: ag }] = await Promise.all([
    db().from("agency_rent_payments").select("period, amount_due, amount_paid, paid_at, note").eq("agency_id", m.agency.id).eq("contract_id", contractId).limit(500),
    db().from("agency_rent_updates").select("effective_date, old_rent, new_rent, pct, index_name, index_ref, created_at").eq("agency_id", m.agency.id).eq("contract_id", contractId).order("effective_date", { ascending: false }).limit(50),
    db().from("agency_incidents").select(I_COLS).eq("agency_id", m.agency.id).eq("asset_id", kk.asset_id).order("created_at", { ascending: false }).limit(100),
    db().from("agency_owner_reports").select("id, period, data, draft, status, approved_at, sent_at, sent_via").eq("agency_id", m.agency.id).eq("contract_id", contractId).order("period", { ascending: false }).limit(24),
    people(m.agency.id, [kk.asset_id]),
    db().from("agency_owner_links").select("token, views, viewed_at, expires_at").eq("agency_id", m.agency.id).eq("asset_id", kk.asset_id).eq("purpose", "gestion").is("revoked_at", null).gt("expires_at", today.toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db().from("agencies").select("incident_threshold").eq("id", m.agency.id).maybeSingle(),
  ]);
  const p = (pays ?? []) as Payment[], u = (ups ?? []) as RentUpdate[];
  const pp = ppl.get(kk.asset_id);
  const months = paymentMonths(kk, p, u, today);
  return {
    contract: kk, where: where(kk), owner: pp?.owner ?? null, tenant: pp?.tenant ?? null,
    rent: currentRent(kk, u, today), lau: lauTerms(kk), end: termEnd(kk, today), nextUpdate: nextUpdateDate(kk, u, today),
    months, owed: owed(paymentMonths(kk, p, u, today, 120)), updates: u, incidents: (incs ?? []) as (Incident & { description: string | null; supplier: string | null; reported_by: string })[],
    reports: (reps ?? []) as { id: string; period: string; draft: string | null; status: string; approved_at: string | null; sent_at: string | null; sent_via: string | null }[],
    portal: link ? { link: `${publicUrl()}/propietario/${link.token}`, views: link.views as number, viewedAt: link.viewed_at as string | null } : null,
    threshold: Number(ag?.incident_threshold ?? 300),
  };
}

async function contractOf(m: Membership, id: string) {
  const { data } = await db().from("agency_contracts").select(K_COLS).eq("id", id).eq("agency_id", m.agency.id).eq("kind", "alquiler").maybeSingle();
  if (!data) throw new Error("Contrato no encontrado.");
  return data as unknown as KRow;
}

/* ------------------------------ Cobros y renta ------------------------------ */

export async function recordPayment(m: Membership, contractId: string, i: { period: string; paid: number; paidAt: string | null; note: string | null }) {
  assertWritable(m.agency);
  const k = await contractOf(m, contractId);
  const { data: ups } = await db().from("agency_rent_updates").select("effective_date, old_rent, new_rent, pct, index_name").eq("agency_id", m.agency.id).eq("contract_id", contractId);
  const period = `${i.period.slice(0, 7)}-01`;
  const due = currentRent(k, (ups ?? []) as RentUpdate[], new Date(`${period}T12:00:00Z`)) ?? i.paid;
  const { error } = await db().from("agency_rent_payments").upsert({ agency_id: m.agency.id, contract_id: contractId, asset_id: k.asset_id, period, amount_due: due, amount_paid: round2(i.paid), paid_at: i.paid > 0 ? i.paidAt ?? new Date().toISOString().slice(0, 10) : null, note: i.note?.slice(0, 500) || null, created_by: m.userId }, { onConflict: "contract_id,period" });
  if (error) throw new Error(error.message);
  await addActivity(m, { asset_id: k.asset_id, kind: "sistema", section: "gestion", body: `Cobro de ${monthName(period)}: ${i.paid.toLocaleString("es-ES")} € de ${due.toLocaleString("es-ES")} €.` });
}

/** Actualización anual de la renta con el porcentaje que la persona ha consultado (IPC o IRAV del INE, o lo pactado). */
export async function addRentUpdate(m: Membership, contractId: string, i: { pct: number; index: "ipc" | "irav" | "pactado" | "otro"; ref: string | null; effective: string }) {
  assertWritable(m.agency);
  const k = await contractOf(m, contractId);
  const { data: ups } = await db().from("agency_rent_updates").select("effective_date, old_rent, new_rent, pct, index_name").eq("agency_id", m.agency.id).eq("contract_id", contractId);
  const old = currentRent(k, (ups ?? []) as RentUpdate[], new Date(`${i.effective}T12:00:00Z`));
  if (!old) throw new Error("El contrato no tiene renta mensual: complétala antes de actualizarla.");
  const next = applyUpdate(old, i.pct);
  const { error } = await db().from("agency_rent_updates").insert({ agency_id: m.agency.id, contract_id: contractId, effective_date: i.effective, old_rent: old, new_rent: next, pct: i.pct, index_name: i.index, index_ref: i.ref?.slice(0, 300) || null, created_by: m.userId });
  if (error) throw new Error(error.message);
  await addActivity(m, { asset_id: k.asset_id, kind: "sistema", section: "gestion", body: `Renta actualizada desde el ${i.effective}: ${old.toLocaleString("es-ES")} € → ${next.toLocaleString("es-ES")} € (${i.pct.toLocaleString("es-ES")} %, ${i.index.toUpperCase()}${i.ref ? `, ${i.ref}` : ""}).` });
  return { old, next, where: where(k) };
}

/* ------------------------------ Incidencias ------------------------------ */

export type IncidentInput = { title: string; description: string | null; reportedBy: "inquilino" | "propietario" | "agencia"; urgency: "normal" | "urgente" };

export async function addIncident(m: Membership, contractId: string, i: IncidentInput) {
  assertWritable(m.agency);
  const k = await contractOf(m, contractId);
  if (i.title.trim().length < 3) throw new Error("Describe la incidencia en pocas palabras.");
  const { error } = await db().from("agency_incidents").insert({ agency_id: m.agency.id, asset_id: k.asset_id, contract_id: contractId, title: i.title.trim().slice(0, 160), description: i.description?.slice(0, 2000) || null, reported_by: i.reportedBy, urgency: i.urgency, created_by: m.userId });
  if (error) throw new Error(error.message);
  await addActivity(m, { asset_id: k.asset_id, kind: "sistema", section: "gestion", body: `Incidencia${i.urgency === "urgente" ? " urgente" : ""}: ${i.title.trim()}.` });
}

/**
 * Presupuesto, proveedor, estado y coste final. Un presupuesto por encima del umbral de la agencia pasa a
 * «Esperando al propietario» y se le avisa con el enlace a su portal.
 */
export async function updateIncident(m: Membership, id: string, i: { status?: IncidentStatus; supplier?: string | null; estimate?: number | null; final?: number | null; payer?: string | null }) {
  assertWritable(m.agency);
  const { data: inc } = await db().from("agency_incidents").select("id, asset_id, contract_id, title, status, cost_estimate").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!inc) throw new Error("Incidencia no encontrada.");
  const { data: ag } = await db().from("agencies").select("incident_threshold").eq("id", m.agency.id).maybeSingle();
  const threshold = Number(ag?.incident_threshold ?? 300);
  const at = new Date().toISOString();
  let status = i.status ?? inc.status;
  const estimate = i.estimate !== undefined ? i.estimate : inc.cost_estimate;
  // Con presupuesto por encima del umbral no se repara sin el visto bueno del propietario.
  if ((status === "en_curso" || status === "abierta") && inc.status !== "aprobada" && needsOwnerApproval(estimate, threshold)) status = "aprobacion";
  const patch: Record<string, unknown> = { status, updated_at: at };
  if (i.supplier !== undefined) patch.supplier = i.supplier?.slice(0, 160) || null;
  if (i.estimate !== undefined) patch.cost_estimate = i.estimate;
  if (i.final !== undefined) patch.cost_final = i.final;
  if (i.payer !== undefined) patch.payer = i.payer || null;
  if (status === "resuelta") patch.resolved_at = at;
  await db().from("agency_incidents").update(patch).eq("agency_id", m.agency.id).eq("id", id);
  await addActivity(m, { asset_id: inc.asset_id, kind: "sistema", section: "gestion", body: `Incidencia «${inc.title}»: ${status === "aprobacion" ? `presupuesto de ${Number(estimate).toLocaleString("es-ES")} € pendiente del propietario` : status}.` });
  let notice: { link: string; text: string; email: string | null; sent: boolean } | null = null;
  if (status === "aprobacion" && inc.status !== "aprobacion") {
    const portal = await ownerPortal(m, inc.asset_id);
    const ppl = (await people(m.agency.id, [inc.asset_id])).get(inc.asset_id);
    const first = ppl?.owner?.full_name.split(/\s+/)[0];
    const text = `${first ? `Hola, ${first}:` : "Hola:"}\n\nHay una reparación en tu piso que necesita tu visto bueno: ${inc.title}. El presupuesto es de ${Number(estimate).toLocaleString("es-ES")} €.\n\nPuedes aprobarlo o rechazarlo en tu portal:\n${portal.link}\n\nUn saludo,\n${m.agency.name}`;
    const sent = ppl?.owner?.email ? (await sendPlain(m.agency.id, ppl.owner.email, `Presupuesto para aprobar: ${inc.title}`, text).catch(() => false)) === true : false;
    notice = { link: portal.link, text, email: ppl?.owner?.email ?? null, sent };
  }
  return { status, notice };
}

/* ------------------------------ Portal del propietario ------------------------------ */

/** Enlace del portal del propietario (uno vigente por inmueble; se reutiliza). */
export async function ownerPortal(m: Membership, assetId: string) {
  const { data: cur } = await db().from("agency_owner_links").select("token").eq("agency_id", m.agency.id).eq("asset_id", assetId).eq("purpose", "gestion").is("revoked_at", null).gt("expires_at", new Date().toISOString()).limit(1).maybeSingle();
  if (cur) return { link: `${publicUrl()}/propietario/${cur.token}`, created: false };
  const ppl = (await people(m.agency.id, [assetId])).get(assetId);
  const token = randomBytes(18).toString("base64url");
  const { error } = await db().from("agency_owner_links").insert({ token, agency_id: m.agency.id, asset_id: assetId, contact_id: ppl?.owner?.id ?? null, purpose: "gestion", expires_at: new Date(Date.now() + PORTAL_DAYS * 86_400_000).toISOString(), created_by: m.userId });
  if (error) throw new Error(error.message);
  await addActivity(m, { asset_id: assetId, kind: "sistema", section: "gestion", body: "Portal del propietario creado." });
  return { link: `${publicUrl()}/propietario/${token}`, created: true };
}

/** Lo que ve el propietario en su portal: contrato, cobros, incidencias (y las que debe aprobar) e informes enviados. */
export async function ownerPortalView(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const { data: l } = await db().from("agency_owner_links").select("id, agency_id, asset_id, purpose, views, expires_at, revoked_at, agencies(name, brand_color, logo_url, contact_phone, contact_email), agency_contacts(full_name)").eq("token", token).maybeSingle();
  if (!l || l.purpose !== "gestion") return null;
  const expired = !!l.revoked_at || new Date(l.expires_at) < new Date();
  if (!expired) await db().from("agency_owner_links").update({ views: (l.views ?? 0) + 1, viewed_at: new Date().toISOString() }).eq("agency_id", l.agency_id).eq("id", l.id);
  const { data: ks } = await db().from("agency_contracts").select(K_COLS).eq("agency_id", l.agency_id).eq("asset_id", l.asset_id).eq("kind", "alquiler").eq("status", "firmado").order("created_at", { ascending: false }).limit(1);
  const k = (ks?.[0] ?? null) as unknown as KRow | null;
  const [{ data: pays }, { data: ups }, { data: incs }, { data: reps }, ppl] = await Promise.all([
    k ? db().from("agency_rent_payments").select("period, amount_due, amount_paid, paid_at").eq("agency_id", l.agency_id).eq("contract_id", k.id).limit(500) : Promise.resolve({ data: [] }),
    k ? db().from("agency_rent_updates").select("effective_date, old_rent, new_rent, pct, index_name, index_ref").eq("agency_id", l.agency_id).eq("contract_id", k.id).order("effective_date", { ascending: false }) : Promise.resolve({ data: [] }),
    db().from("agency_incidents").select(I_COLS).eq("agency_id", l.agency_id).eq("asset_id", l.asset_id).order("created_at", { ascending: false }).limit(30),
    k ? db().from("agency_owner_reports").select("period, draft, sent_at").eq("agency_id", l.agency_id).eq("contract_id", k.id).eq("status", "enviado").order("period", { ascending: false }).limit(12) : Promise.resolve({ data: [] }),
    people(l.agency_id, [l.asset_id]),
  ]);
  const p = (pays ?? []) as Payment[], u = (ups ?? []) as RentUpdate[];
  const tenant = ppl.get(l.asset_id)?.tenant ?? null;
  return {
    id: l.id as string, agencyId: l.agency_id as string, assetId: l.asset_id as string, expired,
    agency: one(l.agencies as never) as unknown as { name: string; brand_color: string | null; logo_url: string | null; contact_phone: string | null; contact_email: string | null },
    owner: (one(l.agency_contacts as never) as { full_name: string } | null)?.full_name ?? null,
    where: k ? where(k) : "tu inmueble",
    contract: k ? { start: k.start_date ?? k.data?.inicio ?? null, end: termEnd(k), rent: currentRent(k, u, new Date()), nextUpdate: nextUpdateDate(k, u), lau: lauTerms(k), tenant: tenant ? `${tenant.full_name.split(/\s+/)[0]} ${tenant.full_name.split(/\s+/)[1]?.[0] ?? ""}.`.replace(/ \.$/, "") : null } : null,
    months: k ? paymentMonths(k, p, u, new Date()) : [], updates: u,
    incidents: (incs ?? []) as (Incident & { description: string | null; supplier: string | null })[],
    reports: (reps ?? []) as { period: string; draft: string | null; sent_at: string | null }[],
  };
}

/** El propietario aprueba o rechaza un presupuesto desde su portal. */
export async function ownerIncidentDecision(token: string, incidentId: string, approved: boolean, comment: string | null) {
  const v = await ownerPortalView(token);
  if (!v || v.expired) throw new Error("Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.");
  const inc = v.incidents.find((x) => x.id === incidentId);
  if (!inc) throw new Error("Esa incidencia no es de tu inmueble.");
  if (inc.status !== "aprobacion") throw new Error("Esta incidencia ya no está esperando tu respuesta.");
  const decision = { approved, comment: comment?.trim().slice(0, 600) || null, at: new Date().toISOString(), via: "portal" };
  await db().from("agency_incidents").update({ status: approved ? "aprobada" : "rechazada", owner_decision: decision, updated_at: decision.at }).eq("agency_id", v.agencyId).eq("id", incidentId).eq("status", "aprobacion");
  const body = `${approved ? "Aprobado" : "Rechazado"} por el propietario: ${inc.title}${inc.cost_estimate != null ? ` (${Number(inc.cost_estimate).toLocaleString("es-ES")} €)` : ""}${decision.comment ? `. «${decision.comment}»` : "."}`;
  await db().from("agency_activities").insert({ agency_id: v.agencyId, asset_id: v.assetId, kind: "sistema", actor: "sistema", section: "gestion", done_at: decision.at, body });
  await audit({ agencyId: v.agencyId, actor: "sistema", action: "propietario.presupuesto", label: body.slice(0, 200), entity: "incidencia", entityId: incidentId, via: "sistema" });
  const { data: k } = await db().from("agency_incidents").select("contract_id").eq("agency_id", v.agencyId).eq("id", incidentId).maybeSingle();
  await notifyTeam(v.agencyId, v.assetId, `incident-${incidentId}-${approved ? "ok" : "ko"}`, `${approved ? "Presupuesto aprobado" : "Presupuesto rechazado"} en ${v.where}`, body, k?.contract_id ? `/panel/alquileres/${k.contract_id}` : `/panel/inmuebles/${v.assetId}`);
}

/* ------------------------------ Informe mensual ------------------------------ */

/** Prepara (o rehace) el borrador del informe de un mes: cifras calculadas aquí, redacción de la IA. */
export async function draftOwnerReport(agency: { id: string; name: string }, contractId: string, period: string, today = new Date()) {
  const { data: k } = await db().from("agency_contracts").select(K_COLS).eq("id", contractId).eq("agency_id", agency.id).maybeSingle();
  if (!k) throw new Error("Contrato no encontrado.");
  const kk = k as unknown as KRow;
  const { data: cur } = await db().from("agency_owner_reports").select("status").eq("agency_id", agency.id).eq("contract_id", contractId).eq("period", period).maybeSingle();
  if (cur && cur.status !== "borrador") throw new Error("Ese informe ya está aprobado: no se rehace.");
  const [{ data: pays }, { data: ups }, { data: incs }, ppl] = await Promise.all([
    db().from("agency_rent_payments").select("period, amount_due, amount_paid, paid_at").eq("agency_id", agency.id).eq("contract_id", contractId),
    db().from("agency_rent_updates").select("effective_date, old_rent, new_rent, pct, index_name").eq("agency_id", agency.id).eq("contract_id", contractId),
    db().from("agency_incidents").select(I_COLS).eq("agency_id", agency.id).eq("asset_id", kk.asset_id).limit(200),
    people(agency.id, [kk.asset_id]),
  ]);
  const pp = ppl.get(kk.asset_id);
  const tenantAlias = pp?.tenant ? pp.tenant.full_name.split(/\s+/)[0] : null;
  const data = reportData({ period, address: where(kk), tenant: tenantAlias, contract: kk, payments: (pays ?? []) as Payment[], updates: (ups ?? []) as RentUpdate[], incidents: (incs ?? []) as Incident[], today });
  const ai = await askClaude({ system: REPORT_SYSTEM, effort: "low", maxTokens: 1200, prompt: `Agencia: ${agency.name}\nPropietario: ${pp?.owner?.full_name ?? "(sin nombre)"}\nMes: ${monthName(period)}\n\nDatos del mes (JSON):\n${JSON.stringify(data)}` }).catch(() => null);
  const draft = (ai?.trim() || fallbackReport(data, agency.name, pp?.owner?.full_name ?? null)).slice(0, 6000);
  const { error } = await db().from("agency_owner_reports").upsert({ agency_id: agency.id, contract_id: contractId, asset_id: kk.asset_id, period, data, draft, status: "borrador" }, { onConflict: "contract_id,period" });
  if (error) throw new Error(error.message);
  return { draft, ai: !!ai };
}

export async function saveReport(m: Membership, id: string, draft: string, approve: boolean) {
  assertWritable(m.agency);
  const { data: r } = await db().from("agency_owner_reports").select("id, status, asset_id, period").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!r) throw new Error("Informe no encontrado.");
  if (r.status === "enviado") throw new Error("Este informe ya se envió.");
  const at = new Date().toISOString();
  await db().from("agency_owner_reports").update({ draft: draft.slice(0, 6000), ...(approve ? { status: "aprobado", approved_by: m.userId, approved_at: at } : {}) }).eq("agency_id", m.agency.id).eq("id", id);
  if (approve) await addActivity(m, { asset_id: r.asset_id, kind: "sistema", section: "gestion", body: `Informe de ${monthName(r.period)} aprobado.` });
}

/** Envía el informe aprobado al propietario (con el enlace a su portal). Sin correo conectado, devuelve el texto. */
export async function sendReport(m: Membership, id: string) {
  assertWritable(m.agency);
  const { data: r } = await db().from("agency_owner_reports").select("id, status, asset_id, period, draft").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!r) throw new Error("Informe no encontrado.");
  if (r.status !== "aprobado") throw new Error("Apruébalo antes de enviarlo.");
  const portal = await ownerPortal(m, r.asset_id);
  const owner = (await people(m.agency.id, [r.asset_id])).get(r.asset_id)?.owner ?? null;
  const text = `${r.draft ?? ""}\n\nTodo el detalle, en tu portal:\n${portal.link}`;
  const ok = owner?.email ? (await sendPlain(m.agency.id, owner.email, `Informe de ${monthName(r.period)}`, text).catch(() => false)) === true : false;
  await db().from("agency_owner_reports").update({ status: "enviado", sent_at: new Date().toISOString(), sent_via: ok ? "correo" : "manual" }).eq("agency_id", m.agency.id).eq("id", id);
  await addActivity(m, { asset_id: r.asset_id, contact_id: owner?.id ?? null, kind: ok ? "email" : "sistema", section: "gestion", body: `Informe de ${monthName(r.period)} ${ok ? "enviado por correo" : "marcado como enviado (a mano)"} al propietario.` });
  return { sent: ok, text, email: owner?.email ?? null };
}

/** Del día 1 al 3 de cada mes: borrador del informe del mes anterior de cada alquiler (nunca se envía solo). */
export async function monthlyOwnerReports(today = new Date()) {
  if (today.getUTCDate() > 3) return 0;
  const { data } = await db().from("agency_contracts").select("agency_id").eq("kind", "alquiler").eq("status", "firmado").limit(10000);
  const ids = [...new Set((data ?? []).map((x) => x.agency_id as string))];
  const ym = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
  for (const id of ids) await enqueue("rentals.reports", { period: `${ym}-01` }, { agencyId: id, dedupeKey: `rentals.reports:${id}:${ym}` });
  return ids.length;
}

registerJob("rentals.reports", async (j) => {
  if (!j.agency_id) return;
  const period = String((j.payload as { period?: string })?.period ?? "");
  const { data: ag } = await db().from("agencies").select("id, name").eq("id", j.agency_id).maybeSingle();
  if (!ag || !/^\d{4}-\d{2}-01$/.test(period)) return;
  const { data: ks } = await db().from("agency_contracts").select("id, asset_id").eq("agency_id", ag.id).eq("kind", "alquiler").eq("status", "firmado").limit(300);
  const { data: done } = await db().from("agency_owner_reports").select("contract_id").eq("agency_id", ag.id).eq("period", period);
  const have = new Set((done ?? []).map((d) => d.contract_id));
  // Los inmuebles con cliente reciben un solo informe por cliente (clients.reports): aquí no se repite.
  const { data: owned } = (ks ?? []).length ? await db().from("agency_assets").select("id").eq("agency_id", ag.id).in("id", (ks ?? []).map((k) => k.asset_id)).not("client_id", "is", null) : { data: [] };
  for (const a of owned ?? []) for (const k of ks ?? []) if (k.asset_id === a.id) have.add(k.id);
  let made = 0;
  for (const k of ks ?? []) {
    if (have.has(k.id)) continue;
    if (made >= 30) break; // coste acotado por agencia y día; el resto, mañana
    try { await draftOwnerReport(ag, k.id, period); made++; } catch (e) { console.error("informe propietario", k.id, e); }
  }
  if (made) await notifyTeam(ag.id, null, `owner-reports-${period}`, `Informes de ${monthName(period)} listos para revisar`, `${made} informe${made === 1 ? "" : "s"} al propietario preparado${made === 1 ? "" : "s"} por la IA. Revísalos y apruébalos antes de enviarlos.`, "/panel/alquileres");
});

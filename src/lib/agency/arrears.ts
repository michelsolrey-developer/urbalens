import "server-only";
/**
 * Impagos: el trabajo diario que aplica la escalera de recordatorios, las acciones de las personas (aprobar el aviso,
 * promesa, pausa, plan de pagos, requerimiento) y el enlace público donde el inquilino acepta el plan.
 * Las reglas están en arrears-core.ts; aquí solo se lee, se guarda y se envía.
 */
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { madridDay, madridDayStartIso } from "@/lib/time";
import { assertWritable, type Membership } from "./service";
import { addActivity } from "./crm";
import { audit } from "./audit-log";
import { notifyTeam } from "./selection";
import { publicUrl } from "./visits";
import { sendPlain } from "./connections";
import { K_COLS, people, where, type KRow, type Person } from "./rentals";
import { monthName, paymentMonths, type Payment, type RentUpdate } from "./rentals-core";
import {
  DEFAULT_DAYS, STEP_TEXT, debtOf, decide, demandDraft, guarantorNotice, nextStepDate, ownerNotice, splitPlan, tenantReminder,
  type ArrearsRow, type Debt, type Installment, type Plan,
} from "./arrears-core";

const db = () => createAdminClient();
const A_COLS = "id, contract_id, status, since, step, step_at, pending_step, promise_date, promise_amount, paused_until, opened_at, closed_at";
const P_COLS = "id, token, total, periods, installments, status, accepted_at, expires_at, created_at";
const PLAN_DAYS = 14;
const MAX_SENDS = 40; // correos de impago por agencia y día; el resto, mañana

type Kind = "abierto" | "recordatorio" | "aviso_pendiente" | "aviso_propietario" | "aviso_avalista" | "promesa" | "promesa_incumplida" | "plan_propuesto" | "plan_aceptado" | "plan_incumplido" | "plan_cumplido" | "pausa" | "reanudar" | "requerimiento" | "cerrado";
type Actor = "sistema" | "persona" | "ia" | "inquilino";
type Ev = { kind: Kind; step?: number | null; channel?: "correo" | "tarea" | "manual" | "portal" | "sistema" | null; amount?: number | null; due_date?: string | null; note?: string | null; actor?: Actor; created_by?: string | null };
type ARow = ArrearsRow & { id: string; contract_id: string; opened_at: string; closed_at: string | null };
type PRow = Plan & { id: string; token: string; accepted_at: string | null; expires_at: string; created_at: string };

async function addEvent(agencyId: string, contractId: string, e: Ev) {
  const { error } = await db().from("agency_arrears_events").insert({ agency_id: agencyId, contract_id: contractId, kind: e.kind, step: e.step ?? null, channel: e.channel ?? null, amount: e.amount ?? null, due_date: e.due_date ?? null, note: e.note?.slice(0, 600) ?? null, actor: e.actor ?? "sistema", created_by: e.created_by ?? null });
  if (error) console.error("impago paso", error.message);
}

async function patchArrears(agencyId: string, id: string, patch: Partial<ArrearsRow> & { closed_at?: string | null }) {
  await db().from("agency_arrears").update({ ...patch, updated_at: new Date().toISOString() }).eq("agency_id", agencyId).eq("id", id);
}

/** Todo lo que hace falta para decidir sobre un contrato: cobros, plan, expediente y personas. */
async function load(agencyId: string, k: KRow, today: string) {
  const [{ data: pays }, { data: ups }, { data: a }, { data: plans }, ppl] = await Promise.all([
    db().from("agency_rent_payments").select("period, amount_due, amount_paid, paid_at").eq("agency_id", agencyId).eq("contract_id", k.id).limit(500),
    db().from("agency_rent_updates").select("effective_date, old_rent, new_rent, pct, index_name").eq("agency_id", agencyId).eq("contract_id", k.id).limit(100),
    db().from("agency_arrears").select(A_COLS).eq("agency_id", agencyId).eq("contract_id", k.id).maybeSingle(),
    db().from("agency_payment_plans").select(P_COLS).eq("agency_id", agencyId).eq("contract_id", k.id).in("status", ["propuesto", "aceptado"]).order("created_at", { ascending: false }).limit(1),
    people(agencyId, [k.asset_id]),
  ]);
  const rows = paymentMonths(k, (pays ?? []) as Payment[], (ups ?? []) as RentUpdate[], new Date(`${today}T12:00:00Z`), 120);
  const ids = ((k.data as { avalistas?: string[] } | null)?.avalistas ?? []).filter((x) => /^[0-9a-f-]{36}$/i.test(x)).slice(0, 4);
  const { data: gs } = ids.length ? await db().from("agency_contacts").select("id, full_name, email, phone").eq("agency_id", agencyId).in("id", ids) : { data: [] };
  const p = ppl.get(k.asset_id);
  return { rows, arrears: (a ?? null) as ARow | null, plan: ((plans ?? [])[0] ?? null) as PRow | null, tenant: p?.tenant ?? null, owner: p?.owner ?? null, guarantors: (gs ?? []) as Person[] };
}

/** Envía por el correo conectado; sin correo (o sin dirección) deja una tarea para llamar. */
async function deliver(m: Pick<Membership, "agency" | "userId">, assetId: string, to: Person | null, msg: { subject: string; text: string }, who: string): Promise<"correo" | "tarea"> {
  const sent = to?.email ? (await sendPlain(m.agency.id, to.email, msg.subject, msg.text).catch(() => false)) === true : false;
  if (sent) {
    await addActivity(m, { asset_id: assetId, contact_id: to?.id ?? null, kind: "email", section: "gestion", actor: "sistema", body: `${msg.subject} (a ${who}, por correo).` });
    return "correo";
  }
  await addActivity(m, { asset_id: assetId, contact_id: to?.id ?? null, kind: "tarea", section: "gestion", actor: "sistema", due_at: new Date().toISOString(), body: `Llamar a ${to?.full_name ?? who}: ${msg.subject}. ${to?.email ? "El correo no se pudo enviar." : "No tiene correo o no hay correo conectado."}\n\n${msg.text}` });
  return "tarea";
}

const ctxOf = (agency: string, k: KRow, s: Awaited<ReturnType<typeof load>>, debt: Debt) => ({ tenant: s.tenant?.full_name ?? null, owner: s.owner?.full_name ?? null, where: where(k), agency, debt, payDay: k.data?.dia_pago ?? 5 });

/** Paso 4 (o cualquier paso aprobado): envía y deja constancia. */
async function sendStep(m: Pick<Membership, "agency" | "userId">, k: KRow, s: Awaited<ReturnType<typeof load>>, step: number, today: string, actor: Actor) {
  const a = s.arrears!;
  const debt = debtOf(s.rows, k.data?.dia_pago, today, s.plan?.status === "aceptado" ? s.plan.periods : []);
  if (debt.total <= 0) return;
  const c = ctxOf(m.agency.name, k, s, debt);
  if (step < 4) {
    const ch = await deliver(m, k.asset_id, s.tenant, tenantReminder(step as 1 | 2 | 3, c), "el inquilino");
    await addEvent(m.agency.id, k.id, { kind: "recordatorio", step, channel: ch, amount: debt.total, actor, created_by: actor === "persona" ? m.userId : null });
  } else {
    const { data: done } = await db().from("agency_arrears_events").select("kind, step, created_at").eq("agency_id", m.agency.id).eq("contract_id", k.id).eq("kind", "recordatorio").gte("created_at", a.opened_at).order("created_at");
    const steps = (done ?? []).map((e) => `${new Date(e.created_at).toLocaleDateString("es-ES", { day: "numeric", month: "short" })}: ${STEP_TEXT[e.step ?? 1].toLowerCase()}`);
    if (s.owner) await addEvent(m.agency.id, k.id, { kind: "aviso_propietario", step, channel: await deliver(m, k.asset_id, s.owner, ownerNotice({ ...c, steps }), "el propietario"), amount: debt.total, actor, created_by: m.userId });
    for (const g of s.guarantors) await addEvent(m.agency.id, k.id, { kind: "aviso_avalista", step, channel: await deliver(m, k.asset_id, g, guarantorNotice({ ...c, guarantor: g.full_name }), "el avalista"), amount: debt.total, note: g.full_name, actor, created_by: m.userId });
    if (!s.owner && !s.guarantors.length) await addEvent(m.agency.id, k.id, { kind: "aviso_propietario", step, channel: "manual", amount: debt.total, note: "Sin propietario ni avalista con datos en el contrato.", actor, created_by: m.userId });
  }
  await patchArrears(m.agency.id, a.id, { step, step_at: today, pending_step: null });
  a.step = step; a.step_at = today; a.pending_step = null;
}

/** Aplica la escalera a un contrato. Devuelve cuántos mensajes ha enviado. */
async function runContract(agency: { id: string; name: string; days: number[]; auto: boolean }, k: KRow, today: string): Promise<number> {
  const m = { agency: { id: agency.id, name: agency.name }, userId: null } as unknown as Pick<Membership, "agency" | "userId">;
  const s = await load(agency.id, k, today);
  let sent = 0;
  for (let i = 0; i < 4; i++) {
    const d = decide({ rows: s.rows, payDay: k.data?.dia_pago, arrears: s.arrears, plan: s.plan, days: agency.days, auto: agency.auto, today });
    if (!d) break;
    if (d.kind === "abrir") {
      const row = { agency_id: agency.id, contract_id: k.id, asset_id: k.asset_id, status: "activo", since: d.since, step: 0, step_at: null, pending_step: null, promise_date: null, promise_amount: null, paused_until: null, opened_at: new Date().toISOString(), closed_at: null, updated_at: new Date().toISOString() };
      // aislado: `row` lleva agency_id de la agencia que se está procesando
      const { data } = await db().from("agency_arrears").upsert(row, { onConflict: "contract_id" }).select(A_COLS).single();
      s.arrears = data as ARow;
      await addEvent(agency.id, k.id, { kind: "abierto", amount: debtOf(s.rows, k.data?.dia_pago, today).total, due_date: d.since });
    } else if (d.kind === "cerrar") {
      await patchArrears(agency.id, s.arrears!.id, { status: "cerrado", closed_at: new Date().toISOString(), pending_step: null, promise_date: null, promise_amount: null });
      if (d.planDone && s.plan) { await db().from("agency_payment_plans").update({ status: "cumplido" }).eq("agency_id", agency.id).eq("id", s.plan.id); await addEvent(agency.id, k.id, { kind: "plan_cumplido" }); }
      await addEvent(agency.id, k.id, { kind: "cerrado", note: "Deuda a cero." });
      await addActivity(m, { asset_id: k.asset_id, kind: "sistema", section: "gestion", body: "Impago cerrado: la deuda está a cero." });
      break;
    } else if (d.kind === "promesa_incumplida") {
      await addEvent(agency.id, k.id, { kind: "promesa_incumplida", due_date: s.arrears!.promise_date, amount: s.arrears!.promise_amount });
      await patchArrears(agency.id, s.arrears!.id, { promise_date: null, promise_amount: null });
      s.arrears!.promise_date = null; s.arrears!.promise_amount = null;
      await notifyTeam(agency.id, k.asset_id, `impago-promesa-${k.id}-${today}`, `Promesa de pago incumplida en ${where(k)}`, `${s.tenant?.full_name ?? "El inquilino"} no ha pagado en la fecha que dijo. Siguen los recordatorios.`, `/panel/alquileres/${k.id}`);
    } else if (d.kind === "plan_incumplido") {
      await db().from("agency_payment_plans").update({ status: "incumplido" }).eq("agency_id", agency.id).eq("id", s.plan!.id);
      await addEvent(agency.id, k.id, { kind: "plan_incumplido" });
      await patchArrears(agency.id, s.arrears!.id, { status: "activo" });
      s.arrears!.status = "activo"; s.plan = null;
      await notifyTeam(agency.id, k.asset_id, `impago-plan-${k.id}-${today}`, `Plan de pagos incumplido en ${where(k)}`, "Falta una cuota. Vuelven los recordatorios del impago.", `/panel/alquileres/${k.id}`);
    } else if (d.kind === "paso") {
      if (d.auto) { await sendStep(m, k, s, d.step, today, "sistema"); sent++; break; }
      await patchArrears(agency.id, s.arrears!.id, { pending_step: d.step });
      await addEvent(agency.id, k.id, { kind: "aviso_pendiente", step: d.step });
      await notifyTeam(agency.id, k.asset_id, `impago-aprobar-${k.id}-${d.step}`, `Impago en ${where(k)}: falta tu aprobación`, `${STEP_TEXT[d.step]}. Revísalo y apruébalo en la ficha del alquiler.`, `/panel/alquileres/${k.id}`);
      break;
    }
  }
  return sent;
}

/** Cada día (desde el cron de la mañana): un trabajo por agencia con alquileres, a las 9:30 de Madrid. */
export async function dailyArrears(now = new Date()) {
  // aislado: solo lee qué agencias tienen alquileres firmados para programar un trabajo por agencia
  const { data } = await db().from("agency_contracts").select("agency_id").eq("kind", "alquiler").eq("status", "firmado").limit(10000);
  const ids = [...new Set((data ?? []).map((x) => x.agency_id as string))];
  const day = madridDay(now);
  const at = new Date(Math.max(now.getTime(), new Date(madridDayStartIso(day)).getTime() + 9.5 * 3_600_000));
  for (const id of ids) await enqueue("rentals.arrears", { day }, { agencyId: id, dedupeKey: `rentals.arrears:${id}:${day}`, runAt: at });
  return ids.length;
}

registerJob("rentals.arrears", async (j) => {
  if (!j.agency_id) return;
  const [{ data: ag }, { data: st }] = await Promise.all([
    db().from("agencies").select("id, name, arrears_days, arrears_auto").eq("id", j.agency_id).maybeSingle(),
    db().from("agency_agent_state").select("paused").eq("agency_id", j.agency_id).maybeSingle(),
  ]);
  if (!ag || st?.paused) return; // «Parar agentes» también para los recordatorios
  const today = madridDay();
  const days = Array.isArray(ag.arrears_days) && ag.arrears_days.length === 4 ? (ag.arrears_days as number[]) : [...DEFAULT_DAYS];
  const { data: ks } = await db().from("agency_contracts").select(K_COLS).eq("agency_id", ag.id).eq("kind", "alquiler").eq("status", "firmado").limit(1000);
  let sent = 0;
  for (const k of (ks ?? []) as unknown as KRow[]) {
    if (sent >= MAX_SENDS) break;
    try { sent += await runContract({ id: ag.id, name: ag.name, days, auto: ag.arrears_auto !== false }, k, today); } catch (e) { console.error("impago", k.id, e); }
  }
});

/* ------------------------------ Lo que ve el panel ------------------------------ */

export type ArrearsView = {
  arrears: ARow | null; debt: Debt; plan: (PRow & { link: string }) | null; next: { step: number; date: string } | null;
  events: { id: string; kind: Kind; step: number | null; channel: string | null; amount: number | null; due_date: string | null; note: string | null; actor: Actor; created_at: string }[];
  days: number[]; hasGuarantor: boolean; hasOwner: boolean;
};

export async function arrearsView(m: Membership, k: KRow, today = madridDay()): Promise<ArrearsView> {
  const [s, { data: ev }, { data: ag }] = await Promise.all([
    load(m.agency.id, k, today),
    db().from("agency_arrears_events").select("id, kind, step, channel, amount, due_date, note, actor, created_at").eq("agency_id", m.agency.id).eq("contract_id", k.id).order("created_at", { ascending: false }).limit(60),
    db().from("agencies").select("arrears_days").eq("id", m.agency.id).maybeSingle(),
  ]);
  const days = Array.isArray(ag?.arrears_days) && ag.arrears_days.length === 4 ? (ag.arrears_days as number[]) : [...DEFAULT_DAYS];
  const debt = debtOf(s.rows, k.data?.dia_pago, today);
  const ladder = debtOf(s.rows, k.data?.dia_pago, today, s.plan?.status === "aceptado" ? s.plan.periods : []);
  const since = s.arrears?.opened_at ?? null;
  return {
    arrears: s.arrears, debt, days, hasGuarantor: s.guarantors.length > 0, hasOwner: !!s.owner,
    plan: s.plan ? { ...s.plan, link: `${publicUrl()}/plan/${s.plan.token}` } : null,
    next: s.arrears?.promise_date || s.arrears?.status === "plan" ? null : nextStepDate(s.arrears, ladder.since, days, today),
    events: ((ev ?? []) as ArrearsView["events"]).filter((e) => !since || e.created_at >= since),
  };
}

/** El paso en que está cada alquiler (para la lista). */
export async function arrearsByContract(agencyId: string) {
  const { data } = await db().from("agency_arrears").select("contract_id, status, step, pending_step, promise_date, since").eq("agency_id", agencyId).neq("status", "cerrado").limit(1000);
  return new Map((data ?? []).map((r) => [r.contract_id as string, r as { status: string; step: number; pending_step: number | null; promise_date: string | null; since: string }]));
}

/** Alquileres con impago abierto, con su deuda de hoy (para el agente y avisos). */
export async function arrearsList(m: Membership, today = madridDay()) {
  const open = await arrearsByContract(m.agency.id);
  if (!open.size) return [];
  const { data: ks } = await db().from("agency_contracts").select(K_COLS).eq("agency_id", m.agency.id).in("id", [...open.keys()].slice(0, 60));
  const list = (ks ?? []) as unknown as KRow[];
  const ppl = await people(m.agency.id, [...new Set(list.map((k) => k.asset_id))]);
  return Promise.all(list.map(async (k) => {
    const s = await load(m.agency.id, k, today);
    const a = open.get(k.id)!;
    return { contractId: k.id, where: where(k), tenant: ppl.get(k.asset_id)?.tenant?.full_name ?? null, debt: debtOf(s.rows, k.data?.dia_pago, today), arrears: a, plan: s.plan ? { status: s.plan.status, installments: s.plan.installments.length } : null };
  }));
}

/** La vista de un impago a partir del id del contrato (comprueba que es de la agencia). */
export async function arrearsViewById(m: Membership, contractId: string) {
  const k = await contractOf(m, contractId);
  return { where: where(k), view: await arrearsView(m, k) };
}

/* ------------------------------ Acciones de las personas ------------------------------ */

async function contractOf(m: Membership, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error("Contrato no encontrado.");
  const { data } = await db().from("agency_contracts").select(K_COLS).eq("id", id).eq("agency_id", m.agency.id).eq("kind", "alquiler").maybeSingle();
  if (!data) throw new Error("Contrato no encontrado.");
  return data as unknown as KRow;
}
async function openOf(m: Membership, k: KRow, today: string) {
  const s = await load(m.agency.id, k, today);
  if (!s.arrears || s.arrears.status === "cerrado") throw new Error("Este alquiler no tiene un impago abierto.");
  return s;
}

/** Aprueba y envía el paso que espera a una persona (el aviso al propietario y al avalista, o un recordatorio). */
export async function approveArrearsStep(m: Membership, contractId: string) {
  assertWritable(m.agency);
  const today = madridDay();
  const k = await contractOf(m, contractId);
  const s = await openOf(m, k, today);
  const step = s.arrears!.pending_step;
  if (!step) throw new Error("No hay ningún paso esperando tu aprobación.");
  await sendStep(m, k, s, step, today, "persona");
  return { step, text: STEP_TEXT[step] };
}

/** Registra una promesa de pago: para los recordatorios hasta esa fecha. */
export async function recordPromise(m: Membership, contractId: string, i: { date: string; amount: number | null; note: string | null; actor?: Actor }) {
  assertWritable(m.agency);
  const today = madridDay();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(i.date) || i.date < today) throw new Error("La fecha de la promesa tiene que ser hoy o más adelante.");
  if (i.date > new Date(Date.now() + 120 * 86_400_000).toISOString().slice(0, 10)) throw new Error("Como mucho, 120 días: para más, propón un plan de pagos.");
  if (i.amount != null && !(i.amount > 0)) throw new Error("La cantidad tiene que ser mayor que cero.");
  const k = await contractOf(m, contractId);
  const s = await openOf(m, k, today);
  await patchArrears(m.agency.id, s.arrears!.id, { promise_date: i.date, promise_amount: i.amount, pending_step: null });
  await addEvent(m.agency.id, k.id, { kind: "promesa", due_date: i.date, amount: i.amount, note: i.note, actor: i.actor ?? "persona", created_by: m.userId });
  await addActivity(m, { asset_id: k.asset_id, kind: "tarea", section: "gestion", due_at: new Date(`${i.date}T17:00:00Z`).toISOString(), body: `Comprobar el pago prometido${i.amount ? ` de ${i.amount.toLocaleString("es-ES")} €` : ""} en ${where(k)}.` });
}

/** Pausa los recordatorios (hasta una fecha, como mucho 60 días) o los reanuda. */
export async function pauseArrears(m: Membership, contractId: string, until: string | null) {
  assertWritable(m.agency);
  const today = madridDay();
  const k = await contractOf(m, contractId);
  const s = await openOf(m, k, today);
  if (until && (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < today)) throw new Error("Elige una fecha a partir de hoy.");
  if (until && until > new Date(Date.now() + 60 * 86_400_000).toISOString().slice(0, 10)) throw new Error("La pausa es de 60 días como mucho.");
  await patchArrears(m.agency.id, s.arrears!.id, { paused_until: until, status: until ? "pausado" : s.plan?.status === "aceptado" ? "plan" : "activo" });
  await addEvent(m.agency.id, k.id, { kind: until ? "pausa" : "reanudar", due_date: until, actor: "persona", created_by: m.userId });
}

/** Propone un plan de pagos y envía al inquilino el enlace para aceptarlo. */
export async function proposePlan(m: Membership, contractId: string, i: { n: number; first: string }) {
  assertWritable(m.agency);
  const today = madridDay();
  const k = await contractOf(m, contractId);
  const s = await openOf(m, k, today);
  if (i.first < today) throw new Error("La primera cuota tiene que ser hoy o más adelante.");
  const debt = debtOf(s.rows, k.data?.dia_pago, today);
  const installments = splitPlan(debt.total, i.n, i.first);
  if (s.plan) await db().from("agency_payment_plans").update({ status: "anulado" }).eq("agency_id", m.agency.id).eq("id", s.plan.id);
  const token = randomBytes(18).toString("base64url");
  const { error } = await db().from("agency_payment_plans").insert({ agency_id: m.agency.id, contract_id: k.id, token, total: debt.total, periods: debt.months.map((x) => x.period), installments, status: "propuesto", expires_at: new Date(Date.now() + PLAN_DAYS * 86_400_000).toISOString(), created_by: m.userId });
  if (error) throw new Error(error.message);
  const link = `${publicUrl()}/plan/${token}`;
  const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  const msg = {
    subject: "Propuesta de plan de pagos",
    text: [s.tenant ? `Hola, ${s.tenant.full_name.split(/\s+/)[0]}:` : "Hola:", "", `Como hablamos, te proponemos repartir los ${eur(debt.total)} pendientes de ${where(k)} en ${i.n} cuotas, que pagarías junto con la renta:`, "", ...installments.map((q) => `- ${new Date(`${q.date}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" })}: ${eur(q.amount)}`), "", `Puedes verlo y aceptarlo aquí (el enlace vale ${PLAN_DAYS} días):`, link, "", `Un saludo,\n${m.agency.name}`].join("\n"),
  };
  const ch = await deliver(m, k.asset_id, s.tenant, msg, "el inquilino");
  await addEvent(m.agency.id, k.id, { kind: "plan_propuesto", channel: ch, amount: debt.total, note: `${i.n} cuotas desde el ${i.first}`, actor: "persona", created_by: m.userId });
  return { link, installments, sent: ch === "correo", text: msg.text, email: s.tenant?.email ?? null };
}

/** Anula el plan propuesto o aceptado; vuelven los recordatorios. */
export async function cancelPlan(m: Membership, contractId: string) {
  assertWritable(m.agency);
  const k = await contractOf(m, contractId);
  const s = await load(m.agency.id, k, madridDay());
  if (!s.plan) throw new Error("No hay ningún plan de pagos en marcha.");
  await db().from("agency_payment_plans").update({ status: "anulado" }).eq("agency_id", m.agency.id).eq("id", s.plan.id);
  if (s.arrears && s.arrears.status === "plan") await patchArrears(m.agency.id, s.arrears.id, { status: "activo" });
  await addEvent(m.agency.id, k.id, { kind: "plan_incumplido", note: "Plan anulado por la agencia.", actor: "persona", created_by: m.userId });
}

/** Borrador del requerimiento de pago con sus fuentes. No se envía: lo revisa una persona y lo manda por burofax. */
export async function arrearsDemand(m: Membership, contractId: string) {
  const today = madridDay();
  const k = await contractOf(m, contractId);
  const s = await openOf(m, k, today);
  const debt = debtOf(s.rows, k.data?.dia_pago, today);
  const text = demandDraft({ ...ctxOf(m.agency.name, k, s, debt), landlord: s.owner?.full_name ?? null, city: null, today });
  await addEvent(m.agency.id, k.id, { kind: "requerimiento", channel: "manual", amount: debt.total, note: "Borrador preparado.", actor: "persona", created_by: m.userId });
  return { text };
}

/* ------------------------------ Enlace del inquilino ------------------------------ */

export async function planView(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  // aislado: se busca por un token aleatorio de 18 bytes; la agencia sale de la propia fila
  const { data: p } = await db().from("agency_payment_plans").select(`${P_COLS}, agency_id, contract_id, agencies(name, brand_color, logo_url, contact_phone, contact_email)`).eq("token", token).maybeSingle();
  if (!p) return null;
  const { data: k } = await db().from("agency_contracts").select(K_COLS).eq("agency_id", p.agency_id).eq("id", p.contract_id).maybeSingle();
  const agency = (Array.isArray(p.agencies) ? p.agencies[0] : p.agencies) as { name: string; brand_color: string | null; logo_url: string | null; contact_phone: string | null; contact_email: string | null } | null;
  return {
    id: p.id as string, agencyId: p.agency_id as string, contractId: p.contract_id as string, assetId: (k as { asset_id?: string } | null)?.asset_id ?? null,
    status: p.status as Plan["status"], total: Number(p.total), installments: p.installments as Installment[], periods: (p.periods as string[]).map((x) => monthName(x)),
    expired: p.status === "propuesto" && new Date(p.expires_at) < new Date(), acceptedAt: p.accepted_at as string | null,
    where: k ? where(k as unknown as KRow) : "tu vivienda", agency,
  };
}

/** El inquilino acepta el plan desde su enlace. */
export async function acceptPlan(token: string) {
  const v = await planView(token);
  if (!v) throw new Error("Este enlace no es válido.");
  if (v.status === "aceptado") return v;
  if (v.status !== "propuesto") throw new Error("Este plan ya no está disponible. Escribe a la inmobiliaria.");
  if (v.expired) throw new Error("Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.");
  const at = new Date().toISOString();
  const { data: upd } = await db().from("agency_payment_plans").update({ status: "aceptado", accepted_at: at }).eq("agency_id", v.agencyId).eq("id", v.id).eq("status", "propuesto").select("id");
  if (!upd?.length) throw new Error("Este plan ya no está disponible. Escribe a la inmobiliaria.");
  await db().from("agency_arrears").update({ status: "plan", pending_step: null, promise_date: null, promise_amount: null, paused_until: null, updated_at: at }).eq("agency_id", v.agencyId).eq("contract_id", v.contractId);
  await addEvent(v.agencyId, v.contractId, { kind: "plan_aceptado", channel: "portal", amount: v.total, note: `${v.installments.length} cuotas`, actor: "inquilino" });
  if (v.assetId) await db().from("agency_activities").insert({ agency_id: v.agencyId, asset_id: v.assetId, kind: "sistema", actor: "sistema", section: "gestion", done_at: at, body: `El inquilino ha aceptado el plan de pagos: ${v.installments.length} cuotas.` });
  await audit({ agencyId: v.agencyId, actor: "sistema", action: "inquilino.plan", label: "Plan de pagos aceptado", entity: "contrato", entityId: v.contractId, via: "sistema" });
  await notifyTeam(v.agencyId, v.assetId, `plan-aceptado-${v.id}`, `Plan de pagos aceptado en ${v.where}`, `${v.installments.length} cuotas. Los recordatorios se paran mientras pague las cuotas en su fecha.`, `/panel/alquileres/${v.contractId}`);
  return { ...v, status: "aceptado" as const, acceptedAt: at };
}

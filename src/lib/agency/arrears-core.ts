/**
 * Impagos: deuda, escalera de recordatorios, promesas y planes de pago. Funciones puras (sin red ni base de datos):
 * se prueban en arrears.test.ts. Las reglas deciden; los mensajes salen de plantillas. La ley se cita con su
 * artículo y enlace, sin consejo jurídico.
 */
import type { MonthRow } from "./rentals-core";
import { LAU_URL, fecha, monthName, round2 } from "./rentals-core";

export const LEC_URL = "https://www.boe.es/buscar/act.php?id=BOE-A-2000-323";
export const DEFAULT_DAYS = [1, 5, 10, 30] as const;

export type ArrearsStatus = "activo" | "pausado" | "plan" | "cerrado";
export type ArrearsRow = {
  status: ArrearsStatus; since: string; step: number; step_at: string | null; pending_step: number | null;
  promise_date: string | null; promise_amount: number | null; paused_until: string | null;
};
export type Installment = { date: string; amount: number };
export type Plan = { status: "propuesto" | "aceptado" | "incumplido" | "cumplido" | "anulado"; total: number; periods: string[]; installments: Installment[] };

const DAY = 86_400_000;
const t = (d: string) => new Date(`${d}T12:00:00Z`).getTime();
export const daysBetween = (from: string, to: string) => Math.round((t(to) - t(from)) / DAY);
export const addDays = (d: string, n: number) => new Date(t(d) + n * DAY).toISOString().slice(0, 10);
const ym = (d: string) => d.slice(0, 7);

/** Día de vencimiento de una mensualidad (el día de pago del contrato, como mucho el 28). */
export const dueDateOf = (period: string, payDay: number | null | undefined) => `${period.slice(0, 8)}${String(Math.min(Math.max(1, payDay ?? 5), 28)).padStart(2, "0")}`;

export type DebtMonth = { period: string; owed: number; dueDate: string };
export type Debt = { total: number; months: DebtMonth[]; since: string | null; daysLate: number };

/**
 * Lo que se debe hoy: mensualidades ya vencidas con algo sin cobrar (de la más antigua a la más reciente).
 * `skip` deja fuera meses (los que ya cubre un plan de pagos aceptado).
 */
export function debtOf(rows: MonthRow[], payDay: number | null | undefined, today: string, skip: string[] = []): Debt {
  const skipYm = new Set(skip.map(ym));
  const months = rows
    .map((r) => ({ period: r.period, owed: round2(Math.max(0, r.due - r.paid)), dueDate: dueDateOf(r.period, payDay) }))
    .filter((r) => r.owed > 0.004 && r.dueDate < today && !skipYm.has(ym(r.period)))
    .sort((a, b) => a.period.localeCompare(b.period));
  const total = round2(months.reduce((s, r) => s + r.owed, 0));
  const since = months[0]?.dueDate ?? null;
  return { total, months, since, daysLate: since ? daysBetween(since, today) : 0 };
}

/** Lo que aún no ha tenido que pagar del plan: cuotas cuyo plazo (con 3 días de margen) no ha pasado. */
export const planNotYetDue = (p: Plan, today: string) => round2(p.installments.filter((i) => addDays(i.date, 3) >= today).reduce((s, i) => s + i.amount, 0));

export type Decision =
  | { kind: "abrir"; since: string }
  | { kind: "cerrar"; planDone: boolean }
  | { kind: "promesa_incumplida" }
  | { kind: "plan_incumplido" }
  | { kind: "paso"; step: number; auto: boolean };

/**
 * Qué toca hoy en un contrato. Una decisión por llamada: quien la aplica actualiza el estado y vuelve a preguntar
 * (como mucho unas pocas veces), así cada regla se prueba sola.
 */
export function decide(i: { rows: MonthRow[]; payDay: number | null | undefined; arrears: ArrearsRow | null; plan: Plan | null; days: readonly number[]; auto: boolean; today: string }): Decision | null {
  const all = debtOf(i.rows, i.payDay, i.today);
  const a = i.arrears;
  if (!a || a.status === "cerrado") return all.total > 0 && all.since ? { kind: "abrir", since: all.since } : null;
  if (all.total <= 0) return { kind: "cerrar", planDone: i.plan?.status === "aceptado" };
  let debt = all;
  if (i.plan?.status === "aceptado") {
    const covered = debtOf(i.rows, i.payDay, i.today).months.filter((m) => i.plan!.periods.some((p) => ym(p) === ym(m.period))).reduce((s, m) => s + m.owed, 0);
    if (covered > planNotYetDue(i.plan, i.today) + 1) return { kind: "plan_incumplido" };
    debt = debtOf(i.rows, i.payDay, i.today, i.plan.periods);
    if (debt.total <= 0) return null; // el plan va al día y no hay deuda nueva
  }
  if (a.paused_until && a.paused_until >= i.today) return null;
  if (a.promise_date) return i.today > a.promise_date ? { kind: "promesa_incumplida" } : null;
  if (a.pending_step) return null;
  const next = a.step + 1;
  if (next > 4 || a.step_at === i.today || !debt.since) return null;
  if (daysBetween(debt.since, i.today) < i.days[next - 1]) return null;
  return { kind: "paso", step: next, auto: next < 4 && i.auto };
}

/** Fecha del siguiente paso de la escalera (para enseñarla en pantalla). */
export function nextStepDate(a: ArrearsRow | null, since: string | null, days: readonly number[], today: string): { step: number; date: string } | null {
  if (!a || a.status === "cerrado" || !since || a.step >= 4) return null;
  if (a.pending_step) return { step: a.pending_step, date: today };
  const step = a.step + 1;
  const date = addDays(since, days[step - 1]);
  return { step, date: date < today ? today : date };
}

export const STEP_LABEL: Record<number, string> = { 1: "1.er recordatorio", 2: "2.º recordatorio", 3: "3.er recordatorio", 4: "Aviso al propietario y al avalista" };
export const STEP_TEXT: Record<number, string> = {
  1: "Primer recordatorio al inquilino",
  2: "Segundo recordatorio, con el desglose por meses",
  3: "Tercero: le ofrecemos un plan de pagos",
  4: "Aviso al propietario y al avalista",
};

/* ------------------------------ Plan de pagos ------------------------------ */

/** Reparte la deuda en `n` cuotas mensuales (céntimos exactos; la última absorbe el redondeo). */
export function splitPlan(total: number, n: number, first: string): Installment[] {
  if (!Number.isInteger(n) || n < 2 || n > 12) throw new Error("El plan va de 2 a 12 cuotas.");
  if (!(total > 0)) throw new Error("No hay deuda que repartir.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(first)) throw new Error("Indica la fecha de la primera cuota.");
  const cents = Math.round(total * 100);
  const base = Math.floor(cents / n);
  const day = Math.min(Number(first.slice(8, 10)), 28);
  const [y, m] = first.split("-").map(Number);
  return Array.from({ length: n }, (_, k) => {
    const d = new Date(Date.UTC(y, m - 1 + k, day)).toISOString().slice(0, 10);
    return { date: d, amount: (k === n - 1 ? cents - base * (n - 1) : base) / 100 };
  });
}

/* ------------------------------ Promesas en texto libre ------------------------------ */

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DIAS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const lastDay = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).toISOString().slice(0, 10);
const mk = (y: number, m0: number, d: number) => { const x = new Date(Date.UTC(y, m0, d)); return x.getUTCMonth() === ((m0 % 12) + 12) % 12 ? x.toISOString().slice(0, 10) : null; };

/**
 * Fecha y, si la dice, cantidad de una promesa de pago escrita en libre («pago el 15», «el viernes te hago la
 * transferencia», «a final de mes», «el 3 de enero 600 €»). Patrones fijos antes que IA: si no hay patrón, null.
 */
export function parsePromise(text: string, today: string): { date: string; amount: number | null } | null {
  const s = plain(text);
  if (!/\b(pag|abon|ingres|transfer|bizum|liquid|saldar|pongo al dia)/.test(s)) return null;
  const [y, mo, d] = today.split("-").map(Number);
  const m0 = mo - 1;
  const eur = /(\d{1,3}(?:[.\s]\d{3})*(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s?(?:€|euros?\b)/.exec(s);
  const amount = eur ? Number(eur[1].replace(/[.\s](?=\d{3}\b)/g, "").replace(",", ".")) || null : null;
  let date: string | null = null;
  const dm = /\b(\d{1,2})\s*(?:de\s+)?(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\b/.exec(s);
  const sl = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/.exec(s);
  const dd = /\b(?:el\s+(?:dia\s+)?|dia\s+)(\d{1,2})\b(?!\s*(?:€|euros|%|\/))/.exec(s);
  const wd = /\b(?:el\s+|este\s+|el proximo\s+)?(lunes|martes|miercoles|jueves|viernes|sabado|domingo)\b/.exec(s);
  if (/pasado manana/.test(s)) date = addDays(today, 2);
  else if (/\bmanana\b/.test(s)) date = addDays(today, 1);
  else if (/\bhoy\b/.test(s)) date = today;
  else if (dm) { const mm = MESES.indexOf(dm[2] === "setiembre" ? "septiembre" : dm[2]); date = mk(mm < m0 ? y + 1 : y, mm, Number(dm[1])); }
  else if (sl) { const mm = Number(sl[2]) - 1; const yy = sl[3] ? (sl[3].length === 2 ? 2000 + Number(sl[3]) : Number(sl[3])) : mm < m0 ? y + 1 : y; date = mk(yy, mm, Number(sl[1])); }
  else if (/final(?:es)? de(?: este)? mes|fin de mes/.test(s)) date = lastDay(y, m0);
  else if (/(principio|primeros|inicio)s? de(?:l)? mes que viene|mes que viene|proximo mes/.test(s)) date = mk(y, m0 + 1, 5);
  else if (/semana que viene|proxima semana/.test(s)) date = addDays(today, 7);
  else if (wd) { const target = DIAS.indexOf(wd[1]); const now = new Date(`${today}T12:00:00Z`).getUTCDay(); date = addDays(today, ((target - now + 7) % 7) || 7); }
  else if (dd) { const n = Number(dd[1]); date = n >= d ? mk(y, m0, n) : mk(y, m0 + 1, n); }
  if (!date || date < today || daysBetween(today, date) > 120) return null;
  return { date, amount };
}

/* ------------------------------ Plantillas ------------------------------ */

export type MsgCtx = { tenant: string | null; owner: string | null; where: string; agency: string; debt: Debt; payDay: number | null | undefined; planLink?: string | null };
const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
const first = (name: string | null) => name?.trim().split(/\s+/)[0] ?? null;
const hello = (name: string | null) => (first(name) ? `Hola, ${first(name)}:` : "Hola:");
const breakdown = (d: Debt) => d.months.map((m) => `- ${monthName(m.period)}: ${eur(m.owed)}`).join("\n");
const sign = (agency: string) => `Un saludo,\n${agency}`;

/** Recordatorio al inquilino (pasos 1 a 3). Cordial, sin amenazas: el objetivo es que pague, no asustar. */
export function tenantReminder(step: 1 | 2 | 3, c: MsgCtx): { subject: string; text: string } {
  const one = c.debt.months.length === 1 ? c.debt.months[0] : null;
  const what = one ? `la renta de ${monthName(one.period)} (${eur(one.owed)})` : `${eur(c.debt.total)} de varias mensualidades`;
  if (step === 1) return {
    subject: one ? `Recordatorio: renta de ${monthName(one.period)}` : "Recordatorio: renta pendiente",
    text: [hello(c.tenant), "", `Te escribimos porque aún no nos consta el pago de ${what} de ${c.where}.`, "", "Si ya lo has hecho, ignora este mensaje y disculpa las molestias. Si ha habido algún problema, contéstanos y lo vemos.", "", sign(c.agency)].join("\n"),
  };
  if (step === 2) return {
    subject: `Importe pendiente: ${eur(c.debt.total)}`,
    text: [hello(c.tenant), "", `Seguimos sin recibir el pago de ${c.where}. Este es el detalle:`, "", breakdown(c.debt), `Total: ${eur(c.debt.total)}`, "", "¿Nos dices qué día podrás pagarlo? Basta con contestar a este correo.", "", sign(c.agency)].join("\n"),
  };
  return {
    subject: "Te proponemos repartir el pago",
    text: [hello(c.tenant), "", `Sigue pendiente ${eur(c.debt.total)} de ${c.where}:`, "", breakdown(c.debt), "", "Si te viene mejor, podemos repartirlo en cuotas que pagarías junto con la renta de cada mes. Contesta a este correo y te enviamos la propuesta, o dinos qué día podrás pagarlo.", "", sign(c.agency)].join("\n"),
  };
}

/** Aviso al propietario (paso 4): qué se debe, qué hemos hecho y qué puede pasar ahora. Sin consejo jurídico. */
export function ownerNotice(c: MsgCtx & { steps: string[] }): { subject: string; text: string } {
  return {
    subject: `Renta pendiente en ${c.where}`,
    text: [hello(c.owner), "", `Te informamos de que en ${c.where} hay ${eur(c.debt.total)} pendientes desde el ${c.debt.since ? fecha(c.debt.since) : "—"}:`, "", breakdown(c.debt), "", "Lo que hemos hecho hasta ahora:", ...c.steps.map((s) => `- ${s}`), "", "Seguimos en contacto con el inquilino. Si quieres, preparamos un requerimiento de pago por escrito; lo revisamos contigo antes de enviarlo.", "", sign(c.agency)].join("\n"),
  };
}

/** Aviso al avalista (paso 4). Solo el importe, el inmueble y que puede contactar con la agencia. */
export function guarantorNotice(c: MsgCtx & { guarantor: string | null }): { subject: string; text: string } {
  return {
    subject: `Aviso como avalista: ${c.where}`,
    text: [hello(c.guarantor), "", `Te escribimos porque figuras como avalista del contrato de alquiler de ${c.where}. A día de hoy hay ${eur(c.debt.total)} pendientes de pago desde el ${c.debt.since ? fecha(c.debt.since) : "—"}.`, "", "Ya lo hemos comunicado al inquilino. Si quieres hablarlo, contesta a este correo.", "", sign(c.agency)].join("\n"),
  };
}

/** Fuentes que acompañan al requerimiento (información, no consejo). */
export const DEMAND_SOURCES = [
  { text: "La falta de pago de la renta permite al arrendador resolver el contrato.", source: "LAU, art. 27.2.a", url: LAU_URL },
  { text: "El inquilino no puede evitar el desahucio pagando si se le requirió el pago por un medio fehaciente con al menos 30 días de antelación a la demanda y no pagó.", source: "LEC, art. 22.4", url: LEC_URL },
];

/** Borrador del requerimiento de pago. Lo revisa una persona (o su abogado) y lo envía por un medio fehaciente. */
export function demandDraft(c: MsgCtx & { landlord: string | null; city: string | null; today: string }): string {
  return [
    `${c.city ? `${c.city}, ` : ""}${fecha(c.today)}`, "",
    `A la atención de ${c.tenant ?? "[nombre del inquilino]"}`, `Inmueble: ${c.where}`, "",
    "REQUERIMIENTO DE PAGO", "",
    `Por la presente, en nombre de ${c.landlord ?? "[arrendador]"}, le requerimos el pago de ${eur(c.debt.total)} correspondientes a las siguientes mensualidades de renta vencidas y no pagadas:`, "",
    breakdown(c.debt), "",
    "Le rogamos que realice el pago en la cuenta habitual del contrato en el plazo más breve posible. Este requerimiento se hace a los efectos del artículo 22.4 de la Ley de Enjuiciamiento Civil.", "",
    "Atentamente,", c.agency, `En representación de ${c.landlord ?? "[arrendador]"}`,
  ].join("\n");
}

/* ------------------------------ Cuotas del plan ------------------------------ */

export const INSTALLMENT_LEAD_DAYS = 3;

/** La cuota que toca recordar hoy: vence en los próximos 3 días (o hoy) y aún no se ha recordado. */
export function installmentToRemind(p: Plan | null, today: string, reminded: string[]): (Installment & { n: number }) | null {
  if (!p || p.status !== "aceptado") return null;
  const i = p.installments.findIndex((q) => q.date >= today && daysBetween(today, q.date) <= INSTALLMENT_LEAD_DAYS && !reminded.includes(q.date));
  return i < 0 ? null : { ...p.installments[i], n: i + 1 };
}

/** Recordatorio de una cuota del plan (plantilla, sin IA). */
export function installmentReminder(c: { tenant: string | null; where: string; agency: string }, q: Installment & { n: number }, total: number): { subject: string; text: string } {
  const when = new Date(`${q.date}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "long" });
  return {
    subject: `Cuota ${q.n} de ${total} del plan de pagos: ${eur(q.amount)} el ${when}`,
    text: [hello(c.tenant), "", `Te recordamos que el ${when} toca la cuota ${q.n} de ${total} del plan de pagos de ${c.where}: ${eur(q.amount)}, junto con la renta de ese mes.`, "", "Si vas a tener algún problema, contéstanos antes de esa fecha y lo vemos.", "", sign(c.agency)].join("\n"),
  };
}

/* ------------------------------ Respuestas del inquilino ------------------------------ */

/** Quita lo citado de una respuesta por correo («> …», «El lun, … escribió:», firma del móvil). */
export function replyText(text: string): string {
  const out: string[] = [];
  for (const line of text.replace(/\r/g, "").split("\n")) {
    if (/^\s*>/.test(line)) continue;
    if (/^\s*(el|on)\b.{0,120}(escribi[oó]|wrote)\s*:?\s*$/i.test(line) || /^-{2,}\s*(mensaje original|original message)/i.test(line) || /^\s*(enviado desde|sent from) mi /i.test(line)) break;
    out.push(line);
  }
  return out.join("\n").trim().slice(0, 4000);
}

/** ¿Habla de pagar? (antes de gastar IA en leer la fecha). */
export const talksAboutPaying = (text: string) => /\b(pag|abon|ingres|transfer|bizum|liquid|saldar|pongo al dia|cobr)/.test(plain(text));

/* ------------------------------ Ajustes y métricas ------------------------------ */

/** Días de la escalera: 4 números enteros, de menor a mayor, del 1 al 120. Devuelve el error en español o null. */
export function daysError(days: unknown): string | null {
  if (!Array.isArray(days) || days.length !== 4 || !days.every((d) => Number.isInteger(d))) return "Indica los cuatro días con números enteros.";
  if (days[0] < 1 || days[3] > 120) return "Los días van del 1 al 120 después del vencimiento.";
  if (!(days[0] < days[1] && days[1] < days[2] && days[2] < days[3])) return "Cada paso tiene que ir después del anterior: los días, de menor a mayor.";
  return null;
}

export type ArrearsStatRow = { status: string; opened_at: string; closed_at: string | null; recovered: number | null; owed: number | null };
export type ArrearsStats = { open: number; openDebt: number; closed: number; recovered: number; within30: number | null; medianDays: number | null };

/** Métricas de los últimos `windowDays` días: abiertos hoy, cerrados, recuperado, % cobrado en 30 días y mediana. */
export function arrearsStats(rows: ArrearsStatRow[], today: string, windowDays = 90): ArrearsStats {
  const from = addDays(today, -windowDays);
  const open = rows.filter((r) => r.status !== "cerrado");
  const closed = rows.filter((r) => r.status === "cerrado" && r.closed_at && r.closed_at.slice(0, 10) >= from);
  const dur = closed.map((r) => daysBetween(r.opened_at.slice(0, 10), r.closed_at!.slice(0, 10))).sort((a, b) => a - b);
  const median = dur.length ? (dur.length % 2 ? dur[(dur.length - 1) / 2] : Math.round((dur[dur.length / 2 - 1] + dur[dur.length / 2]) / 2)) : null;
  return {
    open: open.length, openDebt: round2(open.reduce((s, r) => s + (r.owed ?? 0), 0)),
    closed: closed.length, recovered: round2(closed.reduce((s, r) => s + (r.recovered ?? 0), 0)),
    within30: closed.length ? Math.round((dur.filter((d) => d <= 30).length / closed.length) * 100) : null, medianDays: median,
  };
}

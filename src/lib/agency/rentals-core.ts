/**
 * Gestión del alquiler tras la firma: plazos (LAU), cobros, actualización de renta, incidencias e informe mensual
 * al propietario. Funciones puras (sin red ni base de datos): se prueban en rentals.test.ts.
 * Las fechas de la ley se dan con su artículo y enlace; los índices (IPC, IRAV) los consulta la persona en el INE.
 */
import { contractEnd } from "./captacion-core";

export const LAU_URL = "https://www.boe.es/buscar/act.php?id=BOE-A-1994-26003";
export const INE_IPC_URL = "https://www.ine.es/calcula/";
export const INE_IRAV_URL = "https://www.ine.es/buscar/searchResults.do?searchString=IRAV";

export type RentalContract = {
  id: string; asset_id: string; start_date: string | null; end_date: string | null; monthly_rent: number | null;
  data: { inicio?: string | null; duracion_anos?: number | null; renta_mensual?: number | null; dia_pago?: number | null; arrendador_persona_juridica?: boolean | null; fianza_meses?: number | null; zona_tensionada?: boolean | null } | null;
};
export type Payment = { period: string; amount_due: number; amount_paid: number; paid_at: string | null; note?: string | null };
export type RentUpdate = { effective_date: string; old_rent: number; new_rent: number; pct: number; index_name: string; index_ref?: string | null };
export type IncidentStatus = "abierta" | "aprobacion" | "aprobada" | "rechazada" | "en_curso" | "resuelta";
export type Incident = { id: string; title: string; status: IncidentStatus; urgency: "normal" | "urgente"; cost_estimate: number | null; cost_final: number | null; payer: string | null; created_at: string; resolved_at: string | null; owner_decision?: { approved: boolean; comment: string | null; at: string; via: string } | null };

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addYears = (d: string, y: number) => `${Number(d.slice(0, 4)) + y}${d.slice(4, 10)}`;
const monthStart = (d: string) => `${d.slice(0, 7)}-01`;
const addMonths = (ym1: string, n: number) => { const [y, m] = ym1.split("-").map(Number); const t = new Date(Date.UTC(y, m - 1 + n, 1)); return iso(t); };
const daysBetween = (a: Date, b: string) => Math.round((new Date(`${b}T12:00:00Z`).getTime() - a.getTime()) / 86_400_000);
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
/** 2030-10-01 → «1 de octubre de 2030». */
export const fecha = (d: string) => `${Number(d.slice(8, 10))} de ${MESES[Number(d.slice(5, 7)) - 1]} de ${d.slice(0, 4)}`;
export const round2 = (n: number) => Math.round(n * 100) / 100;

export const startOf = (c: RentalContract) => c.start_date ?? c.data?.inicio ?? null;

/** Renta vigente: la última actualización ya en vigor o, si no hay, la del contrato. */
export function currentRent(c: RentalContract, updates: RentUpdate[], today = new Date()): number | null {
  const live = updates.filter((u) => u.effective_date <= iso(today)).sort((a, b) => b.effective_date.localeCompare(a.effective_date))[0];
  return live?.new_rent ?? c.monthly_rent ?? c.data?.renta_mensual ?? null;
}

/**
 * Plazos de la LAU: duración pactada, prórroga obligatoria hasta 5 años (7 si el arrendador es persona jurídica,
 * art. 9) y prórroga tácita de 3 años más si nadie avisa (art. 10). Se da la fecha y el artículo, no un consejo.
 */
export function lauTerms(c: RentalContract) {
  const start = startOf(c);
  if (!start) return null;
  const pactEnd = contractEnd(c);
  const minYears = c.data?.arrendador_persona_juridica ? 7 : 5;
  const mandatoryEnd = addYears(start, minYears);
  const tacitEnd = addYears(mandatoryEnd, 3);
  return {
    start, pactEnd, minYears, mandatoryEnd, tacitEnd,
    lines: [
      { text: `El inquilino puede prorrogar año a año hasta ${minYears} años: hasta el ${fecha(mandatoryEnd)}.`, source: "LAU, art. 9", url: LAU_URL },
      { text: `Si nadie avisa a tiempo, se prorroga año a año hasta 3 años más: hasta el ${fecha(tacitEnd)}. El arrendador debe avisar con 4 meses y el inquilino con 2.`, source: "LAU, art. 10", url: LAU_URL },
    ],
  };
}

/**
 * Fin del periodo en curso. Si el plazo pactado ya pasó y el contrato sigue firmado, la LAU lo prorroga año a año
 * (art. 9 hasta 5 o 7 años; art. 10, prórroga tácita anual hasta 3 años más): se da el próximo vencimiento anual.
 */
export function termEnd(c: RentalContract, today = new Date()): string | null {
  const pact = contractEnd(c);
  const t = lauTerms(c);
  if (!pact) return null;
  let e = pact;
  while (e <= iso(today) && (!t || e < t.tacitEnd)) e = addYears(e, 1);
  return t && e > t.tacitEnd ? t.tacitEnd : e;
}

/** Fecha de la próxima actualización anual de la renta (aniversario del contrato) a partir de hoy. */
export function nextUpdateDate(c: RentalContract, updates: RentUpdate[], today = new Date()): string | null {
  const start = startOf(c);
  if (!start) return null;
  let d = addYears(start, 1);
  const last = updates.map((u) => u.effective_date).sort().pop();
  while (d <= iso(today) || (last && d <= last)) d = addYears(d, 1);
  return d;
}

/** Nueva renta con el porcentaje que ha consultado la persona (con dos decimales). */
export function applyUpdate(rent: number, pct: number) {
  if (!Number.isFinite(pct) || pct < -20 || pct > 20) throw new Error("El porcentaje debe estar entre -20 % y 20 %.");
  return round2(rent * (1 + pct / 100));
}

export type MonthRow = { period: string; due: number; paid: number; status: "pagado" | "parcial" | "pendiente" | "vencido" | "futuro"; paidAt: string | null };

/** Meses del contrato hasta hoy (los últimos `max`), con lo que se debía y lo cobrado. */
export function paymentMonths(c: RentalContract, payments: Payment[], updates: RentUpdate[], today = new Date(), max = 12): MonthRow[] {
  const start = startOf(c);
  if (!start) return [];
  const day = c.data?.dia_pago ?? 5;
  const out: MonthRow[] = [];
  let p = monthStart(start);
  const last = monthStart(iso(today));
  while (p <= last) {
    const rec = payments.find((x) => x.period.slice(0, 7) === p.slice(0, 7));
    const due = rec?.amount_due ?? currentRent(c, updates, new Date(`${p}T12:00:00Z`)) ?? 0;
    const paid = rec?.amount_paid ?? 0;
    const dueDate = `${p.slice(0, 8)}${String(Math.min(day, 28)).padStart(2, "0")}`;
    const status: MonthRow["status"] = paid >= due && due > 0 ? "pagado" : paid > 0 ? "parcial" : dueDate < iso(today) ? "vencido" : "pendiente";
    out.push({ period: p, due, paid, status, paidAt: rec?.paid_at ?? null });
    p = addMonths(p, 1);
  }
  return out.slice(-max).reverse();
}

export const owed = (rows: MonthRow[]) => round2(rows.filter((r) => r.status === "vencido" || r.status === "parcial").reduce((s, r) => s + Math.max(0, r.due - r.paid), 0));

/** ¿Hace falta el visto bueno del propietario? Por encima del umbral de la agencia, sí. */
export const needsOwnerApproval = (cost: number | null, threshold: number) => cost != null && cost > threshold;

export const INCIDENT_LABEL: Record<IncidentStatus, string> = {
  abierta: "Abierta", aprobacion: "Esperando al propietario", aprobada: "Aprobada por el propietario", rechazada: "Rechazada por el propietario", en_curso: "En reparación", resuelta: "Resuelta",
};
export const OPEN_INCIDENT: IncidentStatus[] = ["abierta", "aprobacion", "aprobada", "en_curso"];

export type ReportData = {
  period: string; address: string; tenant: string | null; rent: number | null;
  due: number; paid: number; owedTotal: number; paidOnTime: boolean;
  incidentsOpened: { title: string; status: string; cost: number | null }[];
  incidentsResolved: { title: string; cost: number | null; payer: string | null }[];
  pendingApproval: number; nextUpdate: string | null; contractEnd: string | null; daysToEnd: number | null;
};

/** Cifras del informe mensual. Las calcula el sistema; la IA solo las redacta. */
export function reportData(i: { period: string; address: string; tenant: string | null; contract: RentalContract; payments: Payment[]; updates: RentUpdate[]; incidents: Incident[]; today?: Date }): ReportData {
  const today = i.today ?? new Date();
  const ym = i.period.slice(0, 7);
  const months = paymentMonths(i.contract, i.payments, i.updates, today, 120);
  const row = months.find((r) => r.period.slice(0, 7) === ym);
  const inMonth = (d: string | null) => !!d && d.slice(0, 7) === ym;
  const end = termEnd(i.contract, today);
  return {
    period: `${ym}-01`, address: i.address, tenant: i.tenant, rent: currentRent(i.contract, i.updates, today),
    due: row?.due ?? 0, paid: row?.paid ?? 0, owedTotal: owed(months), paidOnTime: row?.status === "pagado",
    incidentsOpened: i.incidents.filter((x) => inMonth(x.created_at)).map((x) => ({ title: x.title, status: INCIDENT_LABEL[x.status], cost: x.cost_final ?? x.cost_estimate })),
    incidentsResolved: i.incidents.filter((x) => inMonth(x.resolved_at)).map((x) => ({ title: x.title, cost: x.cost_final, payer: x.payer })),
    pendingApproval: i.incidents.filter((x) => x.status === "aprobacion").length,
    nextUpdate: nextUpdateDate(i.contract, i.updates, today), contractEnd: end, daysToEnd: end ? daysBetween(today, end) : null,
  };
}

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const monthName = (period: string) => `${MONTHS[Number(period.slice(5, 7)) - 1]} de ${period.slice(0, 4)}`;

export const REPORT_SYSTEM = `Eres el gestor de alquileres de una inmobiliaria española. Redactas el informe mensual para el propietario de un piso alquilado.
- Usa SOLO las cifras y hechos del JSON. No inventes importes, fechas, incidencias ni valoraciones del mercado.
- Estructura: saludo breve; cobro del mes; incidencias (abiertas y resueltas, con su coste si consta); lo que necesitamos de él (aprobaciones pendientes); próximas fechas (actualización de renta, fin de contrato).
- Si no hay incidencias, dilo en una línea. Si hay deuda, dilo con claridad y sin dramatizar, y explica qué estamos haciendo solo si consta.
- No des consejos legales ni fiscales. Tono cercano y profesional. 8-16 líneas. Firma con el nombre de la agencia.
Devuelve solo el texto del informe, sin asunto.`;

/** Informe de respaldo si la IA no está disponible: mismo contenido, plantilla fija. */
export function fallbackReport(d: ReportData, agency: string, owner: string | null) {
  const eur = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 2 })} €`;
  const first = owner?.trim().split(/\s+/)[0];
  const lines = [
    `${first ? `Hola, ${first}:` : "Hola:"}`, "",
    `Te resumimos ${monthName(d.period)} en ${d.address}.`,
    d.paidOnTime ? `La renta del mes (${eur(d.due)}) está cobrada.` : d.paid > 0 ? `Este mes se han cobrado ${eur(d.paid)} de ${eur(d.due)}.` : `La renta del mes (${eur(d.due)}) aún no consta como cobrada.`,
    ...(d.owedTotal > 0 ? [`Importe pendiente acumulado: ${eur(d.owedTotal)}.`] : []),
    d.incidentsOpened.length || d.incidentsResolved.length
      ? [...d.incidentsOpened.map((x) => `Incidencia: ${x.title} (${x.status.toLowerCase()}${x.cost != null ? `, ${eur(x.cost)}` : ""}).`), ...d.incidentsResolved.map((x) => `Resuelta: ${x.title}${x.cost != null ? ` (${eur(x.cost)})` : ""}.`)].join("\n")
      : "No ha habido incidencias este mes.",
    ...(d.pendingApproval ? [`Tienes ${d.pendingApproval} presupuesto${d.pendingApproval === 1 ? "" : "s"} pendiente${d.pendingApproval === 1 ? "" : "s"} de aprobar en tu portal.`] : []),
    ...(d.nextUpdate ? [`Próxima actualización de la renta: ${fecha(d.nextUpdate)}.`] : []),
    ...(d.contractEnd && d.daysToEnd != null && d.daysToEnd <= 180 ? [`El periodo en curso del contrato termina el ${fecha(d.contractEnd)}.`] : []),
    "", "Un saludo,", agency,
  ];
  return lines.join("\n");
}

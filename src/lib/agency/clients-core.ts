/* Clientes propietarios: reglas puras (validación del NIF/CIF, honorarios, informe mensual por plantilla). */
import { monthName, round2, type ReportData } from "./rentals-core";

export type ClientKind = "persona" | "sociedad";
export type FeeType = "pct" | "fija" | "ninguno";
export const FEE_TYPES: Record<FeeType, string> = { pct: "% de lo cobrado", fija: "Cuota fija al mes por unidad alquilada", ninguno: "Sin honorarios de gestión" };

const NIF_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";

/** Quita espacios, puntos y guiones, y pasa a mayúsculas. */
export const normTaxId = (v: string) => v.replace(/[\s.\-/]/g, "").toUpperCase();

/** Comprueba un DNI, NIE o CIF español con su dígito de control. Devuelve el texto del error o null. */
export function taxIdError(kind: ClientKind, raw: string): string | null {
  const v = normTaxId(raw);
  if (!v) return null;
  if (/^\d{8}[A-Z]$/.test(v) || /^[XYZ]\d{7}[A-Z]$/.test(v)) {
    const n = Number(v.replace(/^X/, "0").replace(/^Y/, "1").replace(/^Z/, "2").slice(0, 8));
    if (NIF_LETTERS[n % 23] !== v[8]) return "La letra del DNI o NIE no cuadra con el número. Revísalo.";
    return kind === "sociedad" ? "Una sociedad tiene CIF (letra y 8 caracteres, por ejemplo B65432109), no DNI." : null;
  }
  if (/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(v)) {
    const d = v.slice(1, 8).split("").map(Number);
    let sum = 0;
    d.forEach((x, i) => { if (i % 2 === 0) { const y = x * 2; sum += Math.floor(y / 10) + (y % 10); } else sum += x; });
    const c = (10 - (sum % 10)) % 10;
    const ok = v[8] === String(c) || v[8] === "JABCDEFGHI"[c];
    if (!ok) return "El dígito de control del CIF no cuadra. Revísalo.";
    return null;
  }
  return kind === "sociedad" ? "El CIF lleva una letra y 8 caracteres, por ejemplo B65432109." : "El DNI lleva 8 números y una letra (12345678Z); el NIE, X, Y o Z, 7 números y una letra.";
}

/** Para listas: el DNI o NIE de una persona se enseña a medias; el CIF de una sociedad, entero. */
export function maskTaxId(kind: ClientKind, v: string | null): string | null {
  if (!v) return null;
  if (kind === "sociedad") return v;
  return v.length < 5 ? "****" : `${v.slice(0, 1)}****${v.slice(-3)}`;
}

export function initials(name: string): string {
  const w = name.trim().split(/\s+/).filter((x) => !/^(de|del|la|los|las|i|y|sl|sa|slu|cb)$/i.test(x.replace(/\./g, "")));
  return ((w[0]?.[0] ?? "") + (w[1]?.[0] ?? "")).toUpperCase() || "?";
}

/** Honorarios del mes: un % de lo cobrado o una cuota fija por unidad alquilada. Sin IVA. */
export function feeFor(type: FeeType, value: number | null, m: { collected: number; rentedUnits: number }): number {
  if (type === "ninguno" || value == null || value <= 0) return 0;
  return round2(type === "pct" ? (m.collected * value) / 100 : value * m.rentedUnits);
}

const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;

export function feeText(type: FeeType, value: number | null): string {
  if (type === "ninguno" || value == null) return "Sin honorarios de gestión";
  return type === "pct" ? `${String(value).replace(".", ",")} % de lo cobrado` : `${eur(value)} al mes por unidad alquilada`;
}

/** Comprueba los honorarios antes de guardarlos. */
export function feeError(type: unknown, value: unknown): string | null {
  if (!["pct", "fija", "ninguno"].includes(String(type))) return "Elige el tipo de honorarios: % de lo cobrado, cuota fija o sin honorarios.";
  if (type === "ninguno") return null;
  const n = Number(value);
  if (value == null || value === "" || !Number.isFinite(n) || n <= 0) return "Pon el valor de los honorarios, por ejemplo 8 (%) o 50 (€ por unidad).";
  if (type === "pct" && n > 50) return "El porcentaje de gestión no puede pasar del 50 %.";
  if (type === "fija" && n > 10000) return "La cuota fija por unidad no puede pasar de 10.000 €.";
  return null;
}

/* ------------------------------ Informe mensual del cliente ------------------------------ */

export type ClientReportData = {
  period: string; units: number; rented: number; due: number; paid: number; owed: number; fee: number; feeText: string;
  lines: { where: string; due: number; paid: number; paidOnTime: boolean }[];
  opened: { where: string; title: string; status: string; cost: number | null }[];
  resolved: { where: string; title: string; cost: number | null; payer: string | null }[];
  pendingApproval: number; nextDates: { where: string; what: string; date: string }[];
};

/** Suma los informes de cada contrato del cliente en uno solo (cifras calculadas, nunca por la IA). */
export function clientReportData(i: { period: string; units: number; feeType: FeeType; feeValue: number | null; perContract: ReportData[] }): ClientReportData {
  const r = i.perContract;
  const due = round2(r.reduce((s, x) => s + x.due, 0)), paid = round2(r.reduce((s, x) => s + x.paid, 0));
  const next: ClientReportData["nextDates"] = [];
  for (const x of r) {
    if (x.nextUpdate) next.push({ where: x.address, what: "Actualización de la renta", date: x.nextUpdate });
    if (x.contractEnd && x.daysToEnd != null && x.daysToEnd <= 120) next.push({ where: x.address, what: "Fin del periodo del contrato", date: x.contractEnd });
  }
  return {
    period: i.period, units: i.units, rented: r.length, due, paid, owed: round2(r.reduce((s, x) => s + x.owedTotal, 0)),
    fee: feeFor(i.feeType, i.feeValue, { collected: paid, rentedUnits: r.length }), feeText: feeText(i.feeType, i.feeValue),
    lines: r.map((x) => ({ where: x.address, due: x.due, paid: x.paid, paidOnTime: x.paidOnTime })).sort((a, b) => a.where.localeCompare(b.where, "es", { numeric: true })),
    opened: r.flatMap((x) => x.incidentsOpened.map((o) => ({ where: x.address, ...o }))),
    resolved: r.flatMap((x) => x.incidentsResolved.map((o) => ({ where: x.address, ...o }))),
    pendingApproval: r.reduce((s, x) => s + x.pendingApproval, 0),
    nextDates: next.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6),
  };
}

const fecha = (d: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${d.slice(0, 10)}T12:00:00Z`));

/** El texto del informe, por plantilla: mismo contenido cada mes, la persona lo revisa antes de enviarlo. */
export function clientReportText(d: ClientReportData, agency: string, contact: string | null): string {
  const first = contact?.trim().split(/\s+/)[0];
  const out: string[] = [`${first ? `Hola, ${first}:` : "Hola:"}`, "", `Este es el resumen de ${monthName(d.period)} de tus inmuebles.`, ""];
  out.push(`Renta: ${d.rented} de ${d.units} ${d.units === 1 ? "unidad alquilada" : "unidades alquiladas"}. Cobrado ${eur(d.paid)} de ${eur(d.due)}.`);
  const late = d.lines.filter((l) => l.paid < l.due);
  if (late.length) for (const l of late) out.push(`- ${l.where}: pendiente ${eur(round2(l.due - l.paid))}.`);
  else if (d.rented) out.push("Todos los inquilinos han pagado.");
  if (d.owed > 0) out.push(`Deuda acumulada a hoy: ${eur(d.owed)}. Seguimos el impago con la escalera de recordatorios.`);
  out.push("");
  if (!d.opened.length && !d.resolved.length) out.push("Incidencias: ninguna este mes.");
  else {
    out.push("Incidencias:");
    for (const x of d.opened) out.push(`- ${x.where}: ${x.title} (${x.status.toLowerCase()}${x.cost != null ? `, ${eur(x.cost)}` : ""}).`);
    for (const x of d.resolved) out.push(`- ${x.where}: ${x.title}, resuelta${x.cost != null ? ` (${eur(x.cost)}${x.payer ? `, a cargo del ${x.payer}` : ""})` : ""}.`);
  }
  if (d.pendingApproval) out.push("", `Necesitamos tu visto bueno en ${d.pendingApproval === 1 ? "un presupuesto" : `${d.pendingApproval} presupuestos`}: lo tienes en tu portal.`);
  if (d.nextDates.length) { out.push("", "Próximas fechas:"); for (const x of d.nextDates) out.push(`- ${fecha(x.date)}: ${x.what.toLowerCase()} en ${x.where}.`); }
  if (d.fee > 0) out.push("", `Honorarios de gestión del mes: ${eur(d.fee)} + IVA (${d.feeText}).`);
  out.push("", "Un saludo,", agency);
  return out.join("\n");
}

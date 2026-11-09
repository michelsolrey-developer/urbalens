/* Preparar la visita: lo que ya sabemos, lo que hay que confirmar y lo que hay que pedir (puro: tiene tests). */
import type { Check, Metric, ReportSections } from "@/lib/report/types";

export type PrepFact = { label: string; value: string; source: string };
export type PrepQuestion = { level: "red" | "amber"; question: string; detail: string; source: string };

/** Métricas del mercado que importan antes de una visita (alquiler y zona tensionada). */
const MARKET = /tensionad|alquiler|índice/i;

/**
 * Lo que ya sabemos del inmueble con su fuente oficial: Catastro, comprobaciones en verde y las
 * métricas de mercado que condicionan un alquiler.
 */
export function prepFacts(i: { builtM2?: number | null; yearBuilt?: number | null; ref?: string | null; floor?: string | null; door?: string | null; sections?: ReportSections | null }): PrepFact[] {
  const out: PrepFact[] = [];
  if (i.builtM2) out.push({ label: "Superficie construida", value: `${i.builtM2} m²`, source: "Catastro" });
  if (i.yearBuilt) out.push({ label: "Año de construcción", value: String(i.yearBuilt), source: "Catastro" });
  const where = [i.floor && `Planta ${i.floor}`, i.door && `puerta ${i.door}`].filter(Boolean).join(", ");
  if (where) out.push({ label: "Vivienda", value: where, source: "Expediente" });
  if (i.ref) out.push({ label: "Referencia catastral", value: i.ref, source: "Catastro" });
  const s = i.sections;
  for (const c of [...(s?.edificio ?? []), ...(s?.riesgos ?? [])] as Check[]) {
    if (c.level === "green") out.push({ label: c.title, value: c.detail, source: c.source });
  }
  for (const m of (s?.mercado ?? []) as Metric[]) if (MARKET.test(m.label)) out.push({ label: m.label, value: m.value, source: m.source });
  return out;
}

/**
 * Lo que hay que comprobar en la visita: cada aviso del informe se convierte en su pregunta
 * concreta (la que trae el informe; si no, «Comprueba…»), primero lo rojo. También la superficie,
 * si la anunciada supera la del Catastro.
 */
export function prepQuestions(i: { sections?: ReportSections | null; advertisedM2?: number | null; builtM2?: number | null }): PrepQuestion[] {
  const out: PrepQuestion[] = [];
  if (i.advertisedM2 && i.builtM2 && i.advertisedM2 > i.builtM2 * 1.02) {
    out.push({ level: "amber", question: `El anuncio dice ${i.advertisedM2} m² y el Catastro, ${i.builtM2} m² construidos. ¿De dónde sale la diferencia?`, detail: "Pregunta si incluye terraza, zonas comunes o una ampliación sin regularizar; si es una ampliación, pide la licencia.", source: "Catastro" });
  }
  const s = i.sections;
  for (const c of [...(s?.edificio ?? []), ...(s?.riesgos ?? [])] as Check[]) {
    if (c.level !== "red" && c.level !== "amber") continue;
    out.push({ level: c.level, question: c.ask?.trim() || `Comprueba: ${c.title.charAt(0).toLowerCase()}${c.title.slice(1)}.`, detail: c.detail, source: c.source });
  }
  return out.sort((a, b) => (a.level === b.level ? 0 : a.level === "red" ? -1 : 1));
}

/** Enlaces del móvil: llamar, WhatsApp y cómo llegar. */
export function contactLinks(phone: string | null | undefined, address: string | null | undefined) {
  const digits = (phone ?? "").replace(/[^\d+]/g, "");
  const wa = digits ? (digits.startsWith("+") ? digits.slice(1) : digits.length === 9 ? `34${digits}` : digits) : null;
  return {
    tel: digits ? `tel:${digits}` : null,
    whatsapp: wa ? `https://wa.me/${wa}` : null,
    map: address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}` : null,
  };
}

/** La próxima visita de la agenda del inmueble (incluida la que empezó hace menos de 3 horas). */
export function nextVisit<T extends { kind: string; done_at?: string | null; due_at?: string | null }>(acts: T[], now = new Date()): T | null {
  const from = now.getTime() - 3 * 3600_000;
  return acts.filter((x) => x.kind === "visita" && !x.done_at && x.due_at && new Date(x.due_at).getTime() > from).sort((x, y) => (x.due_at ?? "").localeCompare(y.due_at ?? ""))[0] ?? null;
}

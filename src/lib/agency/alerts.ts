/**
 * Alertas del expediente de un inmueble de agencia. Funciones puras (se prueban con tests).
 * Combinan los documentos aportados, sus caducidades y las comprobaciones del informe.
 */
import type { Check, ReportSections } from "@/lib/report/types";
import { REGIONS, regionOfSections, type RegionId } from "@/lib/region";

export type DocKind = "nota_simple" | "cedula" | "cee" | "ite" | "ibi" | "deudas" | "actas" | "otro";
export type Operation = "venta" | "alquiler" | "alquiler_temporada";
export type AlertLevel = "red" | "amber" | "green";
export type Alert = { level: AlertLevel; code: string; text: string; doc?: DocKind };

export const DOC_LABEL: Record<DocKind, string> = {
  nota_simple: "Nota simple", cedula: "Cédula de habitabilidad", cee: "Certificado energético", ite: "Inspección técnica (ITE)",
  ibi: "Recibo del IBI", deudas: "Certificado de deudas con la comunidad", actas: "Actas de la comunidad", otro: "Otro documento",
};

/** Documentos que pide cada operación, con su motivo. */
export const REQUIRED: Record<Operation, { kind: DocKind; why: string; blocking: boolean }[]> = {
  venta: [
    { kind: "cee", why: "Obligatorio para anunciar y vender (RD 390/2021).", blocking: true },
    { kind: "cedula", why: "En Cataluña se exige para transmitir la vivienda, salvo excepciones.", blocking: true },
    { kind: "nota_simple", why: "Cargas y titularidad antes de comprometer la venta.", blocking: false },
    { kind: "ibi", why: "Valor catastral y cuota para el comprador.", blocking: false },
    { kind: "deudas", why: "Lo pide el notario en la firma.", blocking: false },
    { kind: "ite", why: "Si el edificio está obligado, el vendedor debe entregarla.", blocking: false },
  ],
  alquiler: [
    { kind: "cee", why: "Obligatorio para anunciar y alquilar (RD 390/2021).", blocking: true },
    { kind: "cedula", why: "En Cataluña es necesaria para alquilar como vivienda.", blocking: true },
    { kind: "nota_simple", why: "Comprueba que quien alquila es el titular.", blocking: false },
  ],
  alquiler_temporada: [
    { kind: "cee", why: "Obligatorio para anunciar y alquilar (RD 390/2021).", blocking: true },
    { kind: "cedula", why: "En Cataluña es necesaria para alquilar como vivienda.", blocking: true },
  ],
};

/**
 * Documentos de la operación según la comunidad del inmueble. La cédula solo se exige en algunas
 * (ver lib/region); donde las fuentes discrepan se pide sin bloquear. Sin comunidad conocida se
 * mantienen las reglas de Cataluña, que es donde están todos los inmuebles anteriores.
 */
export function requiredDocs(op: Operation, region: RegionId | null): { kind: DocKind; why: string; blocking: boolean }[] {
  const base = REQUIRED[op];
  if (!region || region === "cataluna") return base;
  const r = REGIONS[region];
  if (r.cedula === "no") return base.filter((x) => x.kind !== "cedula");
  return base.map((x) => x.kind !== "cedula" ? x
    : r.cedula === "obligatoria" ? { ...x, why: `En ${r.name} se exige para vender o alquilar la vivienda.` }
    : { ...x, blocking: false, why: `Las fuentes no coinciden sobre si ${r.name} la exige para vivienda usada: confírmalo con el notario.` });
}

export type AgencyDoc = { kind: DocKind; issued_at: string | null; expires_at: string | null; created_at: string; extracted?: { datos?: Record<string, unknown> } | null };

const addYears = (d: string, y: number) => `${Number(d.slice(0, 4)) + y}${d.slice(4, 10)}`;
const addDays = (d: string, n: number) => new Date(new Date(d).getTime() + n * 86_400_000).toISOString().slice(0, 10);
const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v);

/**
 * Fecha de emisión y caducidad de un documento a partir de lo extraído.
 * - Certificado energético: 10 años (5 si la letra es G).
 * - Cédula de habitabilidad: 15 años.
 * - ITE: 10 años.
 * - Nota simple y certificado de deudas: no caducan, pero se recomiendan recientes (90 y 30 días).
 */
export function docDates(kind: DocKind, datos: Record<string, unknown> = {}): { issued: string | null; expires: string | null; freshUntil: string | null } {
  const issued = [datos.fecha, datos.fecha_emision].find(isDate)?.slice(0, 10) ?? null;
  const explicit = isDate(datos.vigencia_hasta) ? datos.vigencia_hasta.slice(0, 10) : null;
  let expires = explicit;
  if (!expires && issued) {
    if (kind === "cee") expires = addYears(issued, /^g$/i.test(String(datos.letra_consumo ?? "")) ? 5 : 10);
    if (kind === "cedula") expires = addYears(issued, 15);
    if (kind === "ite") expires = addYears(issued, 10);
  }
  const freshUntil = issued && kind === "nota_simple" ? addDays(issued, 90) : issued && kind === "deudas" ? addDays(issued, 30) : null;
  return { issued, expires, freshUntil };
}

/**
 * Lo que ya consta en registros oficiales y no hace falta pedir:
 * - Certificado energético inscrito en el registro del ICAEN (letra y fecha; vigencia de 10 años, 5 si es G).
 * - ITE: si el edificio aún no está obligado, o si consta un informe registrado.
 */
export type Registry = { cee: { letter: string; date: string; expires: string; valid: boolean } | null; iteNotDue: boolean; iteCode: string | null };
export function registryEvidence(s: ReportSections | null | undefined, today = new Date()): Registry {
  const all: Check[] = [...(s?.edificio ?? [])];
  const cee = all.find((c) => c.id === "cee");
  const ite = all.find((c) => c.id === "ite");
  let ceeOut: Registry["cee"] = null;
  const m = cee?.detail.match(/Letra ([A-G])\b.*?registrado el (\d{4}-\d{2}-\d{2})/);
  if (m) {
    const expires = `${Number(m[2].slice(0, 4)) + (m[1] === "G" ? 5 : 10)}${m[2].slice(4, 10)}`;
    ceeOut = { letter: m[1], date: m[2], expires, valid: new Date(expires) > today };
  }
  return {
    cee: ceeOut,
    iteNotDue: !!ite && ite.level === "green" && /primera ITE obligatoria/i.test(ite.detail),
    iteCode: ite?.detail.match(/código ([A-Z0-9]+)/i)?.[1] ?? null,
  };
}

const daysBetween = (a: Date, b: string) => Math.round((new Date(b).getTime() - a.getTime()) / 86_400_000);

/** Último documento de cada tipo. */
export function latestDocs(docs: AgencyDoc[]): Map<DocKind, AgencyDoc> {
  const m = new Map<DocKind, AgencyDoc>();
  for (const d of [...docs].sort((a, b) => b.created_at.localeCompare(a.created_at))) if (!m.has(d.kind)) m.set(d.kind, d);
  return m;
}

export type ContractLite = { kind: "alquiler" | "arras"; status: string; start_date: string | null; end_date: string | null; data?: { fecha_limite_escritura?: string | null } | null };

/**
 * Plazos de los contratos validados o firmados:
 * - Alquiler: depositar la fianza en el Incasòl (2 meses desde el inicio), actualización anual de la renta
 *   (aviso 30 días antes) y fin del contrato (preaviso del arrendador de 4 meses).
 * - Arras: fecha límite de la escritura (aviso 15 días antes).
 */
export function contractAlerts(contracts: ContractLite[], today = new Date(), region: RegionId | null = null): Alert[] {
  const out: Alert[] = [];
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  for (const c of contracts.filter((x) => x.status === "validado" || x.status === "firmado")) {
    if (c.kind === "alquiler" && c.start_date) {
      const start = new Date(c.start_date);
      const deposit = new Date(start); deposit.setMonth(deposit.getMonth() + 2);
      const sinceStart = daysBetween(start, iso(today));
      if (sinceStart >= -30 && daysBetween(today, iso(deposit)) >= 0) out.push({ level: "amber", code: "fianza-incasol", text: !region || region === "cataluna" ? `Deposita la fianza del alquiler en el Incasòl antes del ${iso(deposit)}.` : `Deposita la fianza del alquiler en el organismo de ${REGIONS[region].name} antes del ${iso(deposit)} (consulta el plazo de tu comunidad).` });
      const next = new Date(start); while (next <= today) next.setFullYear(next.getFullYear() + 1);
      const left = daysBetween(today, iso(next));
      if (sinceStart > 300 && left <= 30) out.push({ level: "amber", code: "actualizar-renta", text: `El ${iso(next)} toca actualizar la renta del alquiler (en ${left} días).` });
      if (c.end_date) {
        const toEnd = daysBetween(today, c.end_date);
        if (toEnd >= 0 && toEnd <= 150) out.push({ level: toEnd <= 120 ? "red" : "amber", code: "fin-alquiler", text: `El contrato de alquiler vence el ${c.end_date}: si el arrendador no quiere prorrogar debe avisar con 4 meses de antelación.` });
      }
    }
    const lim = c.kind === "arras" ? c.data?.fecha_limite_escritura : null;
    if (lim) {
      const left = daysBetween(today, lim);
      if (left >= 0 && left <= 15) out.push({ level: "amber", code: "escritura", text: `La escritura debe firmarse como máximo el ${lim} (en ${left} días).` });
      else if (left < 0 && c.status === "validado") out.push({ level: "red", code: "escritura", text: `Ha vencido el plazo de la escritura (${lim}). Revisa el contrato de arras.` });
    }
  }
  return out;
}

export function computeAlerts(input: { operation: Operation | null; docs: AgencyDoc[]; report?: { sections: ReportSections } | null; reportStatus?: string; contracts?: ContractLite[] }, today = new Date()): Alert[] {
  const region = regionOfSections(input.report?.sections);
  const out: Alert[] = [...contractAlerts(input.contracts ?? [], today, region)];
  const op: Operation = input.operation ?? "venta";
  const latest = latestDocs(input.docs);
  const reg = registryEvidence(input.report?.sections, today);

  for (const req of requiredDocs(op, region)) {
    const d = latest.get(req.kind);
    if (!d && req.kind === "cee" && reg.cee?.valid) continue; // consta en el registro del ICAEN
    if (!d && req.kind === "ite" && reg.iteNotDue) continue;  // aún no es obligatoria
    if (!d) {
      out.push({ level: req.blocking ? "red" : "amber", code: `falta-${req.kind}`, text: `Falta ${DOC_LABEL[req.kind].toLowerCase()}. ${req.why}`, doc: req.kind });
      continue;
    }
    const { expires, freshUntil } = docDates(req.kind, d.extracted?.datos ?? {});
    const exp = d.expires_at ?? expires;
    if (exp) {
      const left = daysBetween(today, exp);
      if (left < 0) out.push({ level: req.blocking ? "red" : "amber", code: `caducado-${req.kind}`, text: `${DOC_LABEL[req.kind]} caducado el ${exp}.`, doc: req.kind });
      else if (left <= 90) out.push({ level: "amber", code: `caduca-${req.kind}`, text: `${DOC_LABEL[req.kind]} caduca el ${exp} (en ${left} días).`, doc: req.kind });
    }
    if (freshUntil && daysBetween(today, freshUntil) < 0) out.push({ level: "amber", code: `antiguo-${req.kind}`, text: `${DOC_LABEL[req.kind]} de hace más de ${req.kind === "deudas" ? "30" : "90"} días: pide uno actualizado antes de la firma.`, doc: req.kind });
  }

  // Lo que el lector detectó en cada documento (referencia distinta, embargos, ITE desfavorable…).
  for (const [kind, d] of latest) {
    const checks = ((d as AgencyDoc & { checks?: { level: string; text: string }[] }).checks ?? []).filter((c) => c.level === "red");
    for (const c of checks) out.push({ level: "red", code: `doc-${kind}`, text: `${DOC_LABEL[kind]}: ${c.text}`, doc: kind });
  }

  // Lo que dice el informe público del inmueble.
  if (input.reportStatus === "error") out.push({ level: "amber", code: "informe-error", text: "No se pudo generar el informe: revisa la dirección o la referencia catastral." });
  const s = input.report?.sections;
  if (s) {
    const all: Check[] = [...(s.edificio ?? []), ...(s.riesgos ?? []), ...(s.entorno ?? [])];
    const pick = (id: string) => all.find((c) => c.id === id);
    const uso = pick("uso"), calif = pick("calificacion"), huts = pick("huts"), ite = pick("ite"), cee = pick("cee");
    if (uso?.level === "red") out.push({ level: "red", code: "uso", text: uso.detail });
    if (calif?.level === "red") out.push({ level: "red", code: "calificacion", text: calif.detail });
    if (huts?.level === "red" && /este piso/i.test(huts.detail)) out.push({ level: "amber", code: "hut", text: huts.detail });
    if (ite && ite.level === "red" && !latest.has("ite")) out.push({ level: "amber", code: "ite-informe", text: ite.detail, doc: "ite" });
    if (cee?.level === "red" && !latest.has("cee")) out.push({ level: "amber", code: "cee-letra", text: cee.detail, doc: "cee" });
  }

  // Sin duplicados por código; primero lo rojo.
  const seen = new Set<string>();
  const order = { red: 0, amber: 1, green: 2 } as const;
  return out.filter((a) => (seen.has(a.code) ? false : (seen.add(a.code), true))).sort((a, b) => order[a.level] - order[b.level]);
}

export function worstLevel(alerts: Alert[], hasReport: boolean): "red" | "amber" | "green" | "unknown" {
  if (alerts.some((a) => a.level === "red")) return "red";
  if (alerts.some((a) => a.level === "amber")) return "amber";
  return hasReport ? "green" : "unknown";
}

/** Estado de cada documento requerido, para la lista del expediente. */
export function checklist(operation: Operation | null, docs: AgencyDoc[], today = new Date(), sections?: ReportSections | null) {
  const latest = latestDocs(docs);
  const reg = registryEvidence(sections, today);
  const required = requiredDocs(operation ?? "venta", regionOfSections(sections));
  const kinds = [...new Set([...required.map((r) => r.kind), ...(["ite", "ibi", "deudas", "actas", "nota_simple"] as DocKind[])])];
  return kinds.map((kind) => {
    const d = latest.get(kind);
    const req = required.find((r) => r.kind === kind);
    if (!d && kind === "cee" && reg.cee?.valid) return { kind, label: DOC_LABEL[kind], status: "registro" as const, required: !!req, why: `Consta en el registro del ICAEN: letra ${reg.cee.letter}, inscrito el ${reg.cee.date}.`, expires: reg.cee.expires as string | null };
    if (!d && kind === "ite" && reg.iteNotDue) return { kind, label: DOC_LABEL[kind], status: "no_aplica" as const, required: false, why: "El edificio aún no está obligado a pasar la ITE.", expires: null as string | null };
    if (!d) return { kind, label: DOC_LABEL[kind], status: "falta" as const, required: !!req, why: kind === "ite" && reg.iteCode ? `Consta un informe registrado (código ${reg.iteCode}): pídelo al administrador.` : req?.why ?? null, expires: null as string | null };
    const exp = d.expires_at ?? docDates(kind, d.extracted?.datos ?? {}).expires;
    const left = exp ? daysBetween(today, exp) : null;
    return { kind, label: DOC_LABEL[kind], status: left != null && left < 0 ? ("caducado" as const) : left != null && left <= 90 ? ("caduca" as const) : ("vigente" as const), required: !!req, why: req?.why ?? null, expires: exp };
  });
}

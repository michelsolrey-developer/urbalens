/**
 * Analítica de la agencia: cálculos puros (sin base de datos) para la Vista general y la sección Analítica.
 * Todo se calcula con datos que ya están en el panel; las estimaciones se marcan como tales.
 */

export type LeadStage = "nuevo" | "contactado" | "visita" | "oferta" | "ganado" | "perdido";
export const STAGES: LeadStage[] = ["nuevo", "contactado", "visita", "oferta", "ganado"];
export const STAGE_LABEL: Record<LeadStage, string> = { nuevo: "Nuevo", contactado: "Contactado", visita: "Visita", oferta: "Oferta", ganado: "Ganado", perdido: "Perdido" };
const ACTIVE = new Set<LeadStage>(["nuevo", "contactado", "visita", "oferta"]);

const DAY = 86_400_000;
const SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];

/** Mínimo de datos para mostrar un gráfico; por debajo se enseña qué falta. */
export const MIN_POINTS = 3;

export type Month = { key: string; label: string };

/** Los últimos «n» meses, del más antiguo al actual (claves AAAA-MM en hora de Madrid). */
export function monthsBack(n: number, now: Date): Month[] {
  const [y, m] = madridYM(now);
  const out: Month[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    out.push({ key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, label: SHORT[d.getUTCMonth()] });
  }
  return out;
}

function madridYM(d: Date): [number, number] {
  const s = d.toLocaleString("sv-SE", { timeZone: "Europe/Madrid" });
  return [Number(s.slice(0, 4)), Number(s.slice(5, 7))];
}
export const monthKey = (iso: string) => { const [y, m] = madridYM(new Date(iso)); return `${y}-${String(m).padStart(2, "0")}`; };

/* ------------------------- Antigüedad del pipeline ------------------------- */

export const AGE_BUCKETS: { key: string; label: string; short: string; maxDays: number }[] = [
  { key: "semana", label: "≤ 1 semana", short: "≤ 1 sem.", maxDays: 7 },
  { key: "mes", label: "1–4 semanas", short: "1–4 sem.", maxDays: 28 },
  { key: "trimestre", label: "1–3 meses", short: "1–3 m", maxDays: 91 },
  { key: "mas", label: "3+ meses", short: "3+ m", maxDays: Infinity },
];

export type AgingLead = { id: string; status: string; stage_changed_at: string | null; updated_at?: string | null; created_at: string };

/** Oportunidades activas por tiempo en su etapa actual. */
export function aging(leads: AgingLead[], now: Date) {
  const rows = AGE_BUCKETS.map((b) => ({ key: b.key, label: b.label, short: b.short, value: 0, byStage: {} as Partial<Record<LeadStage, number>> }));
  for (const l of leads) {
    if (!ACTIVE.has(l.status as LeadStage)) continue;
    const since = new Date(l.stage_changed_at ?? l.updated_at ?? l.created_at).getTime();
    const days = Math.max(0, (now.getTime() - since) / DAY);
    const i = AGE_BUCKETS.findIndex((b) => days <= b.maxDays);
    const r = rows[i];
    r.value++;
    r.byStage[l.status as LeadStage] = (r.byStage[l.status as LeadStage] ?? 0) + 1;
  }
  const total = rows.reduce((s, r) => s + r.value, 0);
  const stale = rows[2].value + rows[3].value;
  return { rows, total, stale };
}

/* ----------------------------- Nuevos clientes ----------------------------- */

export type ClientGroup = "comprador" | "propietario" | "inquilino" | "otro";
export const CLIENT_GROUPS: { key: ClientGroup; label: string }[] = [
  { key: "comprador", label: "Compradores" },
  { key: "propietario", label: "Propietarios" },
  { key: "inquilino", label: "Inquilinos" },
  { key: "otro", label: "Otros" },
];

/** Un contacto cuenta una vez, por su rol principal (propietario > comprador > inquilino > otro). */
export function clientGroup(roles: string[] | null | undefined): ClientGroup {
  const r = roles ?? [];
  if (r.includes("propietario")) return "propietario";
  if (r.includes("comprador")) return "comprador";
  if (r.includes("inquilino")) return "inquilino";
  return "otro";
}

export function clientsPerMonth(contacts: { created_at: string; roles: string[] | null }[], months: Month[]) {
  const idx = new Map(months.map((m, i) => [m.key, i]));
  const rows = months.map((m) => ({ key: m.key, label: m.label, values: { comprador: 0, propietario: 0, inquilino: 0, otro: 0 } as Record<ClientGroup, number> }));
  for (const c of contacts) {
    const i = idx.get(monthKey(c.created_at));
    if (i === undefined) continue;
    rows[i].values[clientGroup(c.roles)]++;
  }
  const total = rows.reduce((s, r) => s + Object.values(r.values).reduce((a, b) => a + b, 0), 0);
  return { rows, total };
}

/* --------------------------------- Embudo --------------------------------- */

const ORD: Record<string, number> = { nuevo: 0, contactado: 1, visita: 2, oferta: 3, ganado: 4 };

/**
 * Hasta qué etapa llegó cada oportunidad: la mayor entre su etapa actual y las de su historial
 * (una oportunidad perdida en «visita» cuenta como que llegó a visita).
 */
export function funnel(leads: { id: string; status: string }[], history: { lead_id: string; to_status: string }[]) {
  const best = new Map<string, number>();
  for (const l of leads) best.set(l.id, ORD[l.status] ?? 0);
  for (const h of history) {
    if (!best.has(h.lead_id)) continue;
    const o = ORD[h.to_status];
    if (o !== undefined && o > best.get(h.lead_id)!) best.set(h.lead_id, o);
  }
  const reached = STAGES.map((_, i) => [...best.values()].filter((o) => o >= i).length);
  return STAGES.map((s, i) => ({
    key: s, label: STAGE_LABEL[s], value: reached[i],
    rate: i === 0 ? null : reached[i - 1] ? reached[i] / reached[i - 1] : null,
  }));
}

/** Motivos de pérdida más frecuentes (agrupa mayúsculas y espacios). */
export function lostReasons(leads: { status: string; lost_reason: string | null }[], top = 5) {
  const map = new Map<string, { label: string; value: number }>();
  for (const l of leads) {
    if (l.status !== "perdido") continue;
    const raw = (l.lost_reason ?? "").trim().replace(/\s+/g, " ").replace(/\.$/, "");
    const k = raw.toLowerCase() || "—";
    const e = map.get(k) ?? { label: raw ? raw[0].toUpperCase() + raw.slice(1) : "Sin motivo anotado", value: 0 };
    e.value++;
    map.set(k, e);
  }
  const all = [...map.values()].sort((a, b) => b.value - a.value);
  if (all.length <= top) return all;
  const rest = all.slice(top - 1).reduce((s, x) => s + x.value, 0);
  return [...all.slice(0, top - 1), { label: "Otros motivos", value: rest }];
}

/* --------------------------------- Cartera --------------------------------- */

export type OpGroup = "venta" | "alquiler";
export const opGroup = (op: string | null | undefined): OpGroup => (op && op.startsWith("alquiler") ? "alquiler" : "venta");

export function assetsPerMonth(assets: { created_at: string; operation: string | null }[], months: Month[]) {
  const idx = new Map(months.map((m, i) => [m.key, i]));
  const rows = months.map((m) => ({ key: m.key, label: m.label, values: { venta: 0, alquiler: 0 } as Record<OpGroup, number> }));
  for (const a of assets) {
    const i = idx.get(monthKey(a.created_at));
    if (i !== undefined) rows[i].values[opGroup(a.operation)]++;
  }
  return { rows, total: rows.reduce((s, r) => s + r.values.venta + r.values.alquiler, 0) };
}

export type ReadyAsset = { report_status: string; alerts: { code: string; level: string }[] | null };

/** Completo: informe listo, sin documentos que falten y sin nada bloqueante (rojo). Un expediente con un
 *  documento caducado o una alerta roja no está completo aunque tenga todos los papeles. */
export const isComplete = (a: ReadyAsset) => a.report_status === "listo" && !(a.alerts ?? []).some((x) => x.code.startsWith("falta-") || x.level === "red");

/** Expedientes completos, con documentación pendiente o bloqueados, o sin informe todavía. */
export function readiness(assets: ReadyAsset[]) {
  const out = { listos: 0, faltan: 0, sinInforme: 0 };
  for (const a of assets) {
    if (a.report_status !== "listo") out.sinInforme++;
    else if (!isComplete(a)) out.faltan++;
    else out.listos++;
  }
  return out;
}

export function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b), h = Math.floor(s.length / 2);
  return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2;
}

/** Días (mediana) desde el alta del inmueble hasta que se aprobó su anuncio. */
export function daysToListing(assets: { created_at: string; listing_approved?: string | null }[]) {
  const xs = assets.filter((a) => a.listing_approved).map((a) => Math.max(0, (new Date(a.listing_approved!).getTime() - new Date(a.created_at).getTime()) / DAY));
  const m = median(xs);
  return { median: m === null ? null : Math.round(m * 10) / 10, n: xs.length };
}

/* ---------------------------- Trabajo de la IA ---------------------------- */

/**
 * Minutos que tardaría una persona en hacer cada tarea a mano. Es una estimación que se muestra como tal,
 * para dar una idea del tiempo ahorrado; no es una medición.
 */
export const AI_TASKS = [
  { key: "informes", label: "Informes de inmueble", minutes: 45 },
  { key: "documentos", label: "Documentos leídos", minutes: 8 },
  { key: "fotos", label: "Fotos descritas", minutes: 2 },
  { key: "anuncios", label: "Anuncios redactados", minutes: 40 },
  { key: "contratos", label: "Contratos redactados", minutes: 60 },
  { key: "peticiones", label: "Peticiones de documentación", minutes: 10 },
  { key: "tramites", label: "Trámites preparados", minutes: 20 },
] as const;
export type AiTaskKey = (typeof AI_TASKS)[number]["key"];

export function aiWork(counts: Partial<Record<AiTaskKey, number>>) {
  const rows = AI_TASKS.map((t) => ({ key: t.key, label: t.label, value: counts[t.key] ?? 0, minutes: (counts[t.key] ?? 0) * t.minutes }));
  const total = rows.reduce((s, r) => s + r.value, 0);
  const hours = Math.round(rows.reduce((s, r) => s + r.minutes, 0) / 6) / 10;
  return { rows, total, hours };
}

/* ---------------------------------- Equipo ---------------------------------- */

export type TeamActivity = { created_by: string | null; kind: string; actor: string | null; due_at: string | null; done_at: string | null };

export function teamStats(acts: TeamActivity[], members: { user_id: string; email: string }[], now: Date) {
  const rows = new Map(members.map((m) => [m.user_id, { id: m.user_id, name: m.email, hechas: 0, vencidas: 0, visitas: 0, notas: 0 }]));
  for (const a of acts) {
    if (!a.created_by || (a.actor && a.actor !== "persona") || a.kind === "sistema") continue;
    const r = rows.get(a.created_by);
    if (!r) continue;
    const scheduled = !!a.due_at && (a.kind === "tarea" || a.kind === "visita");
    if (scheduled && a.done_at) { r.hechas++; if (a.kind === "visita") r.visitas++; }
    else if (scheduled && new Date(a.due_at!).getTime() < now.getTime()) r.vencidas++;
    else if (!scheduled) r.notas++;
  }
  return [...rows.values()].sort((a, b) => b.hechas + b.notas - (a.hechas + a.notas));
}

/** «Nombre» legible a partir del correo, para etiquetas cortas. */
/** Nombre corto para saludar: la primera palabra del email, con mayúscula («marta.lopez@…» → «Marta»). */
export const firstName = (email: string | null | undefined) => { const w = (email ?? "").split("@")[0].split(/[._\-+0-9]+/).find(Boolean) ?? ""; return w ? w[0].toUpperCase() + w.slice(1) : ""; };
export const shortName = (email: string) => { const s = email.split("@")[0].replace(/[._-]+/g, " "); return s ? s[0].toUpperCase() + s.slice(1) : email; };

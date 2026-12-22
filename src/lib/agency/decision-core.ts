/**
 * Reglas de decisión de la IA (paso 6). Parte pura, sin red ni base de datos, con tests.
 *
 * - Cada acción que puede hacer una IA (Gestor IA, Asistente, agentes) tiene un riesgo por defecto.
 * - Cada agencia puede subir o bajar el riesgo y elegir el modo: sola, propuesta o siempre una persona.
 * - Hay un suelo fijo de Urbalens: acciones que ninguna agencia puede dejar en «sola».
 * - La IA no da un porcentaje de seguridad: marca motivos de duda concretos. Si hay alguno, la decide una persona.
 * - La autonomía se gana: con 50 propuestas seguidas y un 98 % aprobadas tal cual, se propone pasar a «sola».
 * Ver docs/arquitectura/comunicacion.md, «Autonomía de la IA».
 */

export type Risk = "bajo" | "medio" | "alto";
export type Mode = "sola" | "propuesta" | "persona";
export type Scope = "gestor" | "asistente" | "interesados" | "documentacion" | "anuncios" | "captacion" | "seguimiento";
export type Limit = "importe" | "horario";
export type Spec = {
  key: string; label: [string, string]; risk: Risk;
  /** Suelo fijo: nunca «sola», lo diga quien lo diga. Con el motivo, para enseñarlo. */
  floor?: [string, string];
  limits?: Limit[];
  /** Quién decide por encima del importe (presupuestos). */
  owner?: boolean;
};

export const RISKS: Risk[] = ["bajo", "medio", "alto"];
export const MODES: Mode[] = ["sola", "propuesta", "persona"];
export const RISK_LABEL: Record<Risk, [string, string]> = { bajo: ["Bajo", "Low"], medio: ["Medio", "Medium"], alto: ["Alto", "High"] };
export const MODE_LABEL: Record<Mode, [string, string]> = { sola: ["Sola", "On its own"], propuesta: ["Propuesta", "Proposal"], persona: ["Siempre una persona", "Always a person"] };
export const MODE_HINT: Record<Mode, [string, string]> = {
  sola: ["La IA lo hace y queda registrado, con unos minutos para deshacerlo.", "The AI does it and it's logged, with a few minutes to undo it."],
  propuesta: ["La IA lo prepara y una persona lo aprueba con un clic.", "The AI prepares it and a person approves it with one click."],
  persona: ["La IA avisa y lo decide una persona desde cero.", "The AI flags it and a person decides from scratch."],
};
/** Modo que sale del riesgo cuando la agencia no ha elegido otro. */
export const modeFor = (r: Risk): Mode => (r === "bajo" ? "sola" : r === "medio" ? "propuesta" : "persona");

const LEGAL: [string, string] = ["Temas legales: Urbalens informa, nunca asesora sin que lo revise una persona.", "Legal matters: Urbalens informs, never advises without a person checking."];
const DELETE: [string, string] = ["Borrar o quitar accesos no se puede deshacer del todo.", "Deleting or removing access can't be fully undone."];
const PERSONAL: [string, string] = ["Sacar datos personales hacia fuera siempre lo decide una persona.", "Sending personal data outside is always a person's call."];
const MONEY: [string, string] = ["Gastar dinero por encima de tu umbral siempre lo decide una persona.", "Spending above your threshold is always a person's call."];
const FIRST: [string, string] = ["El primer mensaje a alguien nuevo lo revisa una persona.", "The first message to someone new is checked by a person."];
const RULES: [string, string] = ["Las reglas de la IA solo las cambia quien administra la agencia.", "Only agency admins change the AI rules."];

export const CATALOG: Record<Scope, { title: [string, string]; actions: Spec[] }> = {
  gestor: {
    title: ["Gestor IA", "AI manager"],
    actions: [
      { key: "responder_plantilla", label: ["Responder con una plantilla", "Reply with a template"], risk: "bajo", limits: ["horario"] },
      { key: "responder_libre", label: ["Responder con un mensaje redactado", "Reply with a written message"], risk: "medio", limits: ["horario"] },
      { key: "primer_mensaje", label: ["Primer mensaje a alguien nuevo", "First message to someone new"], risk: "alto", floor: FIRST },
      { key: "proponer_cita", label: ["Proponer o fijar una cita", "Propose or book a visit"], risk: "medio", limits: ["horario"] },
      { key: "encargar", label: ["Encargar a un proveedor habitual", "Assign to a regular supplier"], risk: "medio", limits: ["importe"] },
      { key: "presupuesto", label: ["Aprobar un presupuesto", "Approve a quote"], risk: "alto", limits: ["importe"], owner: true, floor: MONEY },
      { key: "verificar", label: ["Cerrar cuando el inquilino confirma", "Close when the tenant confirms"], risk: "bajo" },
      { key: "reabrir", label: ["Reabrir cuando el inquilino dice que sigue igual", "Reopen when the tenant says it's not fixed"], risk: "medio" },
      { key: "registrar_proveedor", label: ["Anotar lo que dice el proveedor (acepta, presupuesto, hecho, no puede)", "Record what the supplier says (accepts, quote, done, can't)"], risk: "bajo" },
      { key: "registrar_propietario", label: ["Anotar el sí o el no del propietario a un presupuesto", "Record the owner's yes or no to a quote"], risk: "medio" },
      { key: "legal", label: ["Fianza, contrato, desahucio y otros temas legales", "Deposit, contract, eviction and other legal matters"], risk: "alto", floor: LEGAL },
      { key: "queja", label: ["Quejas, amenazas o tono tenso", "Complaints, threats or a tense tone"], risk: "alto", floor: ["Una queja o una amenaza siempre la atiende una persona.", "A complaint or threat is always handled by a person."] },
      { key: "datos_personales", label: ["Dar datos de una persona a otra", "Share one person's details with another"], risk: "alto", floor: PERSONAL },
    ],
  },
  asistente: {
    title: ["Asistente del panel", "Panel assistant"],
    actions: [
      { key: "proponer_contacto", label: ["Crear un contacto", "Create a contact"], risk: "bajo" },
      { key: "proponer_oportunidad", label: ["Crear una oportunidad", "Create an opportunity"], risk: "bajo" },
      { key: "registrar_solicitud", label: ["Registrar una solicitud", "Log an enquiry"], risk: "bajo" },
      { key: "mover_oportunidad", label: ["Mover una oportunidad de etapa", "Move an opportunity"], risk: "bajo" },
      { key: "proponer_nota", label: ["Añadir una nota o tarea", "Add a note or task"], risk: "bajo" },
      { key: "archivar_archivos", label: ["Archivar documentos", "File documents"], risk: "bajo" },
      { key: "proponer_proveedor", label: ["Dar de alta o editar un proveedor", "Add or edit a supplier"], risk: "bajo" },
      { key: "activar_proveedor", label: ["Pausar o reactivar un proveedor", "Pause or reactivate a supplier"], risk: "bajo" },
      { key: "escribir_en_caso", label: ["Escribir en un caso", "Write in a case"], risk: "medio" },
      { key: "revisar_mensaje", label: ["Aprobar un borrador del Gestor IA", "Approve an AI manager draft"], risk: "medio" },
      { key: "anadir_persona_caso", label: ["Añadir a alguien a un caso", "Add someone to a case"], risk: "medio" },
      { key: "acceso_persona_caso", label: ["Cambiar o quitar el acceso a un caso", "Change or remove case access"], risk: "alto", floor: DELETE },
      { key: "estado_caso", label: ["Cerrar o reabrir un caso", "Close or reopen a case"], risk: "bajo" },
      { key: "encargar_trabajo", label: ["Encargar un trabajo a un proveedor", "Assign a job to a supplier"], risk: "medio" },
      { key: "mover_orden", label: ["Avanzar una orden de trabajo", "Move a work order forward"], risk: "medio" },
      { key: "preparar_respuesta_caso", label: ["Pedir al Gestor IA una respuesta", "Ask the AI manager for a reply"], risk: "bajo" },
      { key: "deshacer_mensaje", label: ["Deshacer un mensaje del Gestor IA", "Undo an AI manager message"], risk: "bajo" },
      { key: "revisar_paso_orden", label: ["Revisar un paso del Gestor IA en una orden", "Review an AI manager step on an order"], risk: "bajo" },
      { key: "control_caso", label: ["Tomar o devolver el control de un caso", "Take or hand back a case"], risk: "bajo" },
      { key: "gestionar_impago", label: ["Dar un paso en un impago", "Take a step on unpaid rent"], risk: "medio" },
      { key: "ajustar_impagos", label: ["Ajustar la escalera de impagos", "Adjust the unpaid-rent ladder"], risk: "medio" },
      { key: "gestionar_edificio", label: ["Gestionar un edificio y sus unidades", "Manage a building and its units"], risk: "bajo" },
      { key: "gestionar_cliente", label: ["Gestionar un cliente propietario", "Manage an owner client"], risk: "medio" },
      { key: "cambiar_regla", label: ["Cambiar una regla de la IA", "Change an AI rule"], risk: "alto", floor: RULES },
    ],
  },
  interesados: { title: ["Agente de interesados", "Leads agent"], actions: [] },
  documentacion: { title: ["Agente de documentación", "Documents agent"], actions: [] },
  anuncios: { title: ["Agente de anuncios", "Listings agent"], actions: [] },
  captacion: { title: ["Agente de captación", "Acquisition agent"], actions: [] },
  seguimiento: { title: ["Agente de seguimiento", "Follow-up agent"], actions: [] },
};
export const SCOPES = Object.keys(CATALOG) as Scope[];
export const AGENT_SCOPES: Scope[] = ["interesados", "documentacion", "anuncios", "captacion", "seguimiento"];
export const specOf = (scope: Scope, key: string) => CATALOG[scope]?.actions.find((a) => a.key === key) ?? null;

/** Lo que la agencia ha decidido para una acción. Lo que no está, sale del catálogo. */
export type Rule = { risk?: Risk | null; mode?: Mode | null; limits?: { max_eur?: number | null; from?: string | null; to?: string | null } | null };

/** Motivos de duda que puede marcar la IA. Son fijos: así se pueden contar y revisar. */
export const DOUBTS = {
  falta_inmueble: ["No sabe de qué inmueble se trata", "Doesn't know which property it is"],
  falta_dato: ["Falta un dato para responder", "A detail is missing to reply"],
  contradiccion: ["Hay mensajes que se contradicen", "Messages contradict each other"],
  sin_plantilla: ["No hay plantilla para esto", "There's no template for this"],
  tono_tenso: ["El tono es tenso", "The tone is tense"],
  fuera_de_tema: ["Pide algo que no es de este caso", "Asks for something outside this case"],
} as const satisfies Record<string, [string, string]>;
export type Doubt = keyof typeof DOUBTS;

export type Ctx = { amount?: number | null; threshold?: number; at?: Date; doubts?: Doubt[]; agentMode?: Mode | null };
export type Decision = { mode: Mode; who: "gestor" | "propietario"; reasons: [string, string][] };

/**
 * Minutos para deshacer lo que la IA hace sola, según el riesgo: lo de riesgo bajo se aplica al momento; el
 * margen queda para lo arriesgado. Decisión de Michel (2026-12-19).
 */
export const UNDO_BY_RISK: Record<Risk, number> = { bajo: 0, medio: 2, alto: 5 };
export const undoMinutes = (risk: Risk) => UNDO_BY_RISK[risk];

const hhmm = (d: Date) => new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Europe/Madrid" }).format(d);
const inHours = (now: string, from: string, to: string) => (from <= to ? now >= from && now < to : now >= from || now < to);

/** El riesgo y el modo que valen hoy para una acción, sin mirar el caso concreto. */
export function effective(spec: Spec, rule: Rule | null | undefined, agentMode?: Mode | null) {
  const risk = rule?.risk ?? spec.risk;
  let mode = agentMode ?? rule?.mode ?? modeFor(risk);
  if (spec.floor && mode === "sola") mode = "propuesta";
  return { risk, mode, locked: !!spec.floor };
}

/**
 * Qué se hace con una acción concreta. Sin IA: reglas de la agencia, suelo fijo, límites y dudas.
 * Solo puede ir a más prudente, nunca a menos.
 */
export function decide(spec: Spec, rule: Rule | null | undefined, ctx: Ctx = {}): Decision {
  const { mode: base } = effective(spec, rule, ctx.agentMode);
  const reasons: [string, string][] = [];
  const rank = (m: Mode) => MODES.indexOf(m);
  let mode = base;
  const raise = (m: Mode, why: [string, string]) => { if (rank(m) > rank(mode)) mode = m; reasons.push(why); };
  if (spec.floor) reasons.push(spec.floor);

  let who: Decision["who"] = "gestor";
  const max = rule?.limits?.max_eur ?? (spec.owner ? ctx.threshold : null) ?? null;
  if (ctx.amount != null && max != null && ctx.amount > max) {
    if (spec.owner) { who = "propietario"; raise("persona", [`Supera los ${max} €: decide el propietario y se avisa al gestor.`, `Over €${max}: the owner decides and the manager is told.`]); }
    else raise("persona", [`Supera el límite de ${max} €.`, `Over the €${max} limit.`]);
  }
  const from = rule?.limits?.from, to = rule?.limits?.to;
  if (from && to && !inHours(hhmm(ctx.at ?? new Date()), from, to)) raise("propuesta", [`Fuera del horario (${from}–${to}): espera a que lo vea una persona.`, `Outside hours (${from}–${to}): waits for a person.`]);
  for (const d of ctx.doubts ?? []) raise("persona", DOUBTS[d]);
  return { mode, who, reasons };
}

/* ------------------------------ La autonomía se gana ------------------------------ */

export type Outcome = "tal_cual" | "corregida" | "descartada";
export const EARN_WINDOW = 50;
export const EARN_RATE = 0.98;

/** Cuántas de las últimas propuestas se aprobaron tal cual (las más recientes primero). */
export function stats(outcomes: Outcome[], window = EARN_WINDOW) {
  const last = outcomes.slice(0, window);
  const ok = last.filter((o) => o === "tal_cual").length;
  return { n: last.length, ok, rate: last.length ? ok / last.length : 0 };
}
/** ¿Proponer pasar a «sola»? 50 propuestas como mínimo y un 98 % tal cual. Nunca en el suelo fijo. */
export function canPromote(spec: Spec, mode: Mode, outcomes: Outcome[]) {
  if (spec.floor || mode === "sola") return false;
  const s = stats(outcomes);
  return s.n >= EARN_WINDOW && s.rate >= EARN_RATE;
}
/** ¿Volver a «propuesta»? Si estando en «sola» se corrigen o deshacen 2 de las 20 últimas. */
export function shouldDemote(mode: Mode, outcomes: Outcome[]) {
  if (mode !== "sola") return false;
  return outcomes.slice(0, 20).filter((o) => o !== "tal_cual").length >= 2;
}

/** Autonomía de los agentes (ya existente) ↔ modo de las reglas. */
export const fromAgent = (a: string): Mode => (a === "automatico" ? "sola" : a === "borrador" ? "persona" : "propuesta");
export const toAgent = (m: Mode) => (m === "sola" ? "automatico" : m === "persona" ? "borrador" : "aprobacion");

/** Valida lo que llega del formulario o del agente: riesgo, modo y límites con formato. */
export function parseRule(spec: Spec, i: { risk?: string | null; mode?: string | null; max_eur?: string | number | null; from?: string | null; to?: string | null }): Rule {
  const risk = RISKS.includes(i.risk as Risk) ? (i.risk as Risk) : null;
  const mode = MODES.includes(i.mode as Mode) ? (i.mode as Mode) : null;
  if (mode === "sola" && spec.floor) throw new Error(spec.floor[0]);
  const limits: NonNullable<Rule["limits"]> = {};
  if (spec.limits?.includes("importe") && i.max_eur !== undefined && i.max_eur !== null && String(i.max_eur).trim() !== "") {
    const n = Number(String(i.max_eur).replace(/\s|€/g, "").replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > 1_000_000) throw new Error("Revisa el importe: un número entre 0 y 1.000.000.");
    limits.max_eur = Math.round(n);
  }
  if (spec.limits?.includes("horario") && (i.from || i.to)) {
    const ok = (s?: string | null) => !!s && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
    if (!ok(i.from) || !ok(i.to) || i.from === i.to) throw new Error("Revisa el horario: dos horas distintas, como 09:00 y 21:00.");
    limits.from = i.from; limits.to = i.to;
  }
  return { risk, mode, limits: Object.keys(limits).length ? limits : null };
}

/* ------------------------------ Vista de la página de reglas ------------------------------ */

export type RuleRowView = {
  scope: Scope; key: string; label: [string, string];
  risk: Risk; defaultRisk: Risk; mode: Mode; modes: Mode[];
  floor: [string, string] | null; limits: Limit[]; owner: boolean;
  values: { max_eur: number | null; from: string | null; to: string | null };
  stats: { n: number; ok: number }; promote: boolean; demote: boolean; custom: boolean;
};

/** Acciones de un agente (autonomía existente) como filas de reglas: el riesgo por defecto sale de su autonomía por defecto. */
export function agentSpec(a: { key: string; label: [string, string]; def: string; options?: string[] }): Spec & { modes: Mode[] } {
  const risk: Risk = a.def === "automatico" ? "bajo" : a.def === "borrador" ? "alto" : "medio";
  return { key: a.key, label: a.label, risk, modes: a.options ? MODES.filter((m) => a.options!.includes(toAgent(m))) : MODES };
}

/** Una fila de la página: lo que vale hoy, si está bloqueada, las cifras y si toca proponer o volver atrás. */
export function rowView(scope: Scope, spec: Spec & { modes?: Mode[] }, rule: Rule | null | undefined, outcomes: Outcome[], o: { agentMode?: Mode | null; threshold?: number } = {}): RuleRowView {
  const { risk, mode } = effective(spec, rule, o.agentMode);
  const modes = (spec.modes ?? MODES).filter((m) => !(spec.floor && m === "sola"));
  const s = stats(outcomes);
  return {
    scope, key: spec.key, label: spec.label, risk, defaultRisk: spec.risk, mode, modes,
    floor: spec.floor ?? null, limits: spec.limits ?? [], owner: !!spec.owner,
    values: { max_eur: rule?.limits?.max_eur ?? (spec.owner ? o.threshold ?? null : null), from: rule?.limits?.from ?? null, to: rule?.limits?.to ?? null },
    stats: { n: s.n, ok: s.ok },
    promote: modes.includes("sola") && canPromote(spec, mode, outcomes),
    demote: shouldDemote(mode, outcomes),
    custom: !!(rule && (rule.risk || rule.mode || rule.limits)),
  };
}

/** ¿Se aprobó tal cual? Compara sin espacios de sobra; para objetos, campo a campo. */
export function sameAsProposed(a: unknown, b: unknown): boolean {
  const norm = (v: unknown): unknown => (typeof v === "string" ? v.trim().replace(/\s+/g, " ") : Array.isArray(v) ? v.map(norm) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined && x !== null && x !== "").sort(([x], [y]) => x.localeCompare(y)).map(([key, x]) => [key, norm(x)])) : v);
  return JSON.stringify(norm(a)) === JSON.stringify(norm(b));
}

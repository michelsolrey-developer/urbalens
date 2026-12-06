/**
 * Agentes configurables por agencia: catálogo, instrucciones de partida, reglas que el agente «entiende»,
 * autonomía por acción y límites fijos que ninguna instrucción puede saltarse.
 * Funciones puras (sin red ni base de datos): se prueban en agents.test.ts.
 */
import { z } from "zod";

export type AgentKind = "interesados" | "documentacion" | "visitas" | "anuncios" | "captacion" | "seguimiento";
export type Autonomy = "borrador" | "aprobacion" | "automatico";

/** Catálogo por proceso. `ready` = configurable hoy; `where` = función que ya existe en otra parte del panel. */
export const CATALOG: { kind: AgentKind; group: "operacion" | "captacion"; name: [string, string]; desc: [string, string]; ready: boolean; where?: string }[] = [
  { kind: "interesados", group: "operacion", ready: true, name: ["Cualificación de interesados", "Lead qualification"], desc: ["Lee los correos de los portales y de tu bandeja, prepara la respuesta, pide los documentos y ordena a los interesados según tus criterios.", "Reads portal and inbox emails, drafts the reply, asks for documents and ranks enquirers by your criteria."] },
  { kind: "documentacion", group: "operacion", ready: false, where: "/panel/inmuebles", name: ["Documentación y verificación", "Documents and verification"], desc: ["Pide al propietario y al administrador lo que falta y lo contrasta con Catastro, el Registro y los registros de cada comunidad. Hoy funciona dentro de cada expediente.", "Asks the owner and the building manager for what's missing and checks it against official registers. Today it works inside each property file."] },
  { kind: "anuncios", group: "operacion", ready: false, where: "/panel/inmuebles", name: ["Anuncios", "Listings"], desc: ["Prepara el anuncio en español, catalán e inglés con las fotos y los datos oficiales. Hoy funciona dentro de cada inmueble.", "Writes the listing in Spanish, Catalan and English with the photos and official data. Today it works inside each property."] },
  { kind: "visitas", group: "operacion", ready: false, name: ["Visitas", "Viewings"], desc: ["Propone huecos agrupados en jornadas, el interesado reserva desde un enlace y recibe los recordatorios.", "Offers slots grouped into viewing days; the enquirer books from a link and gets reminders."] },
  { kind: "captacion", group: "captacion", ready: false, name: ["Captación de propietarios", "Owner prospecting"], desc: ["Detecta oportunidades (anuncios de particulares, pisos que llevan meses publicados) y prepara el mensaje. Lo envía una persona.", "Spots opportunities (private listings, flats listed for months) and drafts the message. A person sends it."] },
  { kind: "seguimiento", group: "captacion", ready: false, name: ["Seguimiento de compradores", "Buyer follow-up"], desc: ["Recuerda a quién llamar, propone inmuebles nuevos a quien encaja y avisa de las ofertas sin respuesta.", "Reminds you who to call, suggests new properties to good fits and flags unanswered offers."] },
];

export const DEFAULT_INSTRUCTIONS: Partial<Record<AgentKind, string>> = {
  interesados: `Responde a cada interesado en su idioma, con un tono cercano y profesional.
Pide DNI o NIE, las 3 últimas nóminas y el contrato de trabajo de todos los que vayan a firmar. Si es autónomo, la última declaración de la renta y los 2 últimos trimestres.
Cumple si los ingresos netos de todos los que firman suman al menos 3 veces la renta. Si no llegan, contesta con amabilidad que no encaja y ofrécele otros pisos de su presupuesto.
Prioriza a quien pueda entrar este mes.
No propongas visitas los sábados ni los domingos.`,
};

/** Acciones del agente de interesados y su autonomía por defecto (prudente: casi todo con tu aprobación). */
export const ACTIONS: { key: string; label: [string, string]; def: Autonomy }[] = [
  { key: "pedir_documentos", label: ["Responder y pedir documentos", "Reply and ask for documents"], def: "aprobacion" },
  { key: "no_encaja", label: ["Decir que no encaja", "Say it isn't a fit"], def: "aprobacion" },
  { key: "proponer_visita", label: ["Proponer visita", "Propose a viewing"], def: "aprobacion" },
  { key: "enviar_propietario", label: ["Enviar el expediente al propietario", "Send the file to the owner"], def: "borrador" },
];
export const defaultAutonomy = () => Object.fromEntries(ACTIONS.map((a) => [a.key, a.def])) as Record<string, Autonomy>;

/** Lo que el agente entiende de las instrucciones. Todo opcional: lo que no se dice, no se aplica. */
export const RulesSchema = z.object({
  language: z.enum(["del_interesado", "espanol"]).nullable().optional(),
  tone: z.string().max(120).nullable().optional(),
  documents: z.array(z.string().max(80)).max(12).optional(),
  selfEmployedDocuments: z.array(z.string().max(80)).max(8).optional(),
  incomeMultiple: z.number().min(1).max(10).nullable().optional(),
  ifNotFit: z.string().max(200).nullable().optional(),
  priority: z.string().max(160).nullable().optional(),
  visitDays: z.array(z.enum(["lunes", "martes", "miercoles", "jueves", "viernes", "sabado", "domingo"])).max(7).optional(),
  visitHours: z.string().max(60).nullable().optional(),
  exceptions: z.array(z.object({ property: z.string().max(80), rule: z.string().max(160) })).max(20).optional(),
  other: z.array(z.string().max(200)).max(10).optional(),
});
export type Rules = z.infer<typeof RulesSchema>;

/**
 * Límites fijos: nada de criterios sobre rasgos protegidos (Ley 15/2022 de igualdad de trato, art. 14 CE).
 * Se comprueba en las instrucciones antes de guardarlas y en cada mejora propuesta.
 */
const PROTECTED: [RegExp, string][] = [
  [/\b(extranjer\w*|nacionalidad|inmigrant\w*|de fuera de (españa|espanya)|origen|étni\w*|etni\w*|raza|gitan\w*|moro\w*|marroqu\w*|rumano\w*|latin\w*|sudamerican\w*|chin[oa]s?|árabe\w*|arabe\w*|africano\w*)\b/i, "origen, nacionalidad o etnia"],
  [/\b(solo (hombres|mujeres|chicos|chicas)|embarazad\w*|sexo|género|genero|gays?|lesbianas?|trans|lgtb\w*)\b/i, "sexo, orientación o identidad"],
  [/\b(mayores de \d+|menores de \d+|jubilad\w*|edad|j[oó]venes|ancian\w*)\b/i, "edad"],
  [/\b(religi\w*|musulm\w*|judí\w*|judi\w*|cristian\w*|islam\w*)\b/i, "religión"],
  [/\b(discapacid\w*|minusv\w*|silla de ruedas|enfermedad)\b/i, "discapacidad o salud"],
];
/** Quitar las palabras de las propias reglas fijas («nunca filtres por nacionalidad») antes de comprobar. */
const NEGATED = /\b(nunca|no)\s+(filtres|filtrar|discrimines|discriminar|tengas en cuenta|preguntes)\b[^.\n]*/gi;
export function protectedCriteria(text: string): string[] {
  const t = text.replace(NEGATED, " ");
  return [...new Set(PROTECTED.filter(([re]) => re.test(t)).map(([, label]) => label))];
}

/** Ingresos frente a renta: «3,4 × la renta». null si falta algún dato. */
export function incomeRatio(monthlyNetIncomes: number[], rent: number | null | undefined) {
  const total = monthlyNetIncomes.filter((n) => Number.isFinite(n) && n > 0).reduce((a, b) => a + b, 0);
  if (!rent || rent <= 0 || !total) return null;
  return Math.round((total / rent) * 10) / 10;
}

export type LeadContext = { name: string; message: string | null; source: string | null; asset: { title: string | null; address: string | null; ref: string | null; rent: number | null; operation: string | null } | null; incomes?: number[] };
export type Decision = { action: "pedir_documentos" | "no_encaja" | "proponer_visita" | "revisar"; reason: string };

/**
 * Decisión previa, sin IA: con lo que ya se sabe del interesado y las reglas. Si hay ingresos, se compara con
 * el múltiplo; si no, lo normal es pedir documentos. Sin inmueble identificado, una persona lo revisa.
 */
export function decide(ctx: LeadContext, rules: Rules): Decision {
  if (!ctx.asset) return { action: "revisar", reason: "No sabemos por qué inmueble pregunta: revísalo antes de responder." };
  const multiple = rules.incomeMultiple ?? null;
  const ratio = ctx.incomes?.length ? incomeRatio(ctx.incomes, ctx.asset.rent) : null;
  if (ratio != null && multiple) {
    return ratio >= multiple
      ? { action: "proponer_visita", reason: `${String(ratio).replace(".", ",")} × la renta: cumple tus criterios (mínimo ${multiple} ×).` }
      : { action: "no_encaja", reason: `${String(ratio).replace(".", ",")} × la renta: no llega al mínimo de ${multiple} ×.` };
  }
  return { action: "pedir_documentos", reason: rules.documents?.length ? `Pedir ${rules.documents.join(", ")}.` : "Pedir la documentación para valorar la solvencia." };
}

export const UNDERSTAND_SYSTEM = `Conviertes las instrucciones que una inmobiliaria da a su agente de interesados en reglas JSON.
Devuelve solo JSON con estas claves (omite las que no aparezcan; no inventes nada):
{"language":"del_interesado"|"espanol","tone":string,"documents":[string],"selfEmployedDocuments":[string],"incomeMultiple":number,"ifNotFit":string,"priority":string,"visitDays":["lunes"…"domingo"],"visitHours":string,"exceptions":[{"property":string,"rule":string}],"other":[string]}
- «visitDays» son los días en los que SÍ se puede visitar (si dicen «no los sábados», quítalo de la semana).
- «incomeMultiple»: cuántas veces la renta deben sumar los ingresos (p. ej. 3).
- «exceptions»: reglas que solo valen para un inmueble concreto (dirección o referencia).
- Textos cortos, en español, en la forma en que los leerá la agencia.`;

export const DRAFT_SYSTEM = `Eres el agente de interesados de una inmobiliaria española. Escribes el mensaje que se enviará al interesado.
- Sigue al pie de la letra las instrucciones y reglas de la agencia.
- Escribe en el idioma del interesado (si no se sabe, en español). Breve: 4-8 líneas. Sin inventar datos del piso.
- Nunca menciones ni tengas en cuenta origen, nacionalidad, sexo, edad, religión, discapacidad u otros rasgos protegidos.
- No prometas nada que la agencia no haya dicho. Firma con el nombre de la agencia.
Devuelve solo el texto del mensaje, sin asunto ni comentarios.`;

/* ------------------------------ Documentos del interesado y solvencia ------------------------------ */

export type DocKind = "dni" | "nomina" | "contrato" | "renta" | "trimestre" | "vida_laboral" | "otro";
export type LeadDoc = { kind: DocKind; holder: string | null; net_monthly: number | null; contract_type?: string | null };
export const DOC_LABEL: Record<DocKind, string> = { dni: "DNI/NIE", nomina: "nóminas", contrato: "contrato de trabajo", renta: "declaración de la renta", trimestre: "trimestres", vida_laboral: "vida laboral", otro: "otro documento" };

/** Qué tipos de documento pide la agencia, a partir de las reglas entendidas («DNI o NIE», «3 nóminas»…). */
export function requiredKinds(rules: Rules): DocKind[] {
  const text = (rules.documents ?? []).join(" · ").toLowerCase();
  const out: DocKind[] = [];
  if (/dni|nie|pasaporte|identidad/.test(text)) out.push("dni");
  if (/n[oó]mina/.test(text)) out.push("nomina");
  if (/contrato/.test(text)) out.push("contrato");
  if (/vida laboral/.test(text)) out.push("vida_laboral");
  return out;
}

const norm = (s: string | null) => (s ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/\s+/g, " ").trim();

/** Ingreso neto mensual por persona: media de sus nóminas; si es autónomo, la renta anual / 12. */
export function incomesFrom(docs: LeadDoc[]): number[] {
  const by = new Map<string, { nominas: number[]; renta: number[] }>();
  for (const d of docs) {
    if (!d.net_monthly || d.net_monthly <= 0 || (d.kind !== "nomina" && d.kind !== "renta" && d.kind !== "trimestre")) continue;
    const k = norm(d.holder) || "?";
    const p = by.get(k) ?? { nominas: [], renta: [] };
    (d.kind === "nomina" ? p.nominas : p.renta).push(Number(d.net_monthly));
    by.set(k, p);
  }
  const avg = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
  return [...by.values()].map((p) => Math.round(p.nominas.length ? avg(p.nominas) : avg(p.renta)));
}

export function missingKinds(required: DocKind[], docs: LeadDoc[]): DocKind[] {
  const have = new Set(docs.map((d) => d.kind));
  const selfEmployed = have.has("renta") || have.has("trimestre");
  return required.filter((k) => !have.has(k) && !(selfEmployed && (k === "nomina" || k === "contrato")));
}

/** Decisión con documentos: lo que falta primero; con ingresos, el múltiplo. Sin documentos, la decisión de siempre. */
export function decideWithDocs(ctx: LeadContext, rules: Rules, docs: LeadDoc[]): Decision {
  if (!docs.length) return decide(ctx, rules);
  if (!ctx.asset) return decide(ctx, rules);
  const missing = missingKinds(requiredKinds(rules), docs);
  const incomes = incomesFrom(docs);
  if (missing.length) return { action: "pedir_documentos", reason: `Ha enviado ${docs.length} documento${docs.length === 1 ? "" : "s"}. Falta: ${missing.map((k) => DOC_LABEL[k]).join(", ")}.` };
  return decide({ ...ctx, incomes }, rules);
}

export const DocExtractSchema = z.object({
  kind: z.enum(["dni", "nomina", "contrato", "renta", "trimestre", "vida_laboral", "otro"]),
  holder: z.string().max(120).nullable(),
  net_monthly: z.number().min(0).max(1_000_000).nullable(),
  period: z.string().max(60).nullable(),
  employer: z.string().max(160).nullable(),
  contract_type: z.enum(["indefinido", "temporal", "autonomo", "otro"]).nullable(),
});
export type DocExtract = z.infer<typeof DocExtractSchema>;

export const DOC_EXTRACT_SYSTEM = `Lees un documento que un interesado en alquilar o comprar un piso ha enviado a una inmobiliaria española.
Devuelve solo JSON: {"kind":"dni"|"nomina"|"contrato"|"renta"|"trimestre"|"vida_laboral"|"otro","holder":string|null,"net_monthly":number|null,"period":string|null,"employer":string|null,"contract_type":"indefinido"|"temporal"|"autonomo"|"otro"|null}
- holder: nombre y apellidos del titular. Nunca copies números de DNI, NIE, cuentas ni direcciones.
- net_monthly: en una nómina, el líquido a percibir del mes (con pagas extra prorrateadas si aparecen). En la renta o los trimestres, el rendimiento neto anual / 12. En otros documentos, null.
- period: mes o año al que se refiere. employer: empresa (o «autónomo»).
- contract_type: en contratos y nóminas, si es indefinido o temporal; en renta o trimestres, «autonomo».
- Si no es legible o no es uno de estos documentos, kind = "otro" y el resto null. No inventes nada.`;

/* ------------------------------ Mejoras propuestas por el agente ------------------------------ */

export type OutcomeRun = { lead_id: string | null; action: string; decision: string; status: string; draft: string | null; draft_original: string | null };
export type OutcomeLead = { id: string; status: string; created_at: string; stage_changed_at: string | null };

/** Resumen con cifras de lo que ha pasado, para que la IA proponga mejoras con evidencia (y la agencia la vea). */
export function summarizeOutcomes(runs: OutcomeRun[], leads: OutcomeLead[]) {
  const decided = runs.filter((r) => r.status === "enviada" || r.status === "descartada");
  const edited = decided.filter((r) => r.status === "enviada" && r.draft && r.draft_original && r.draft.trim() !== r.draft_original.trim());
  const discarded = decided.filter((r) => r.status === "descartada");
  const docRuns = new Map<string, number>();
  for (const r of runs) if (r.action === "pedir_documentos" && r.lead_id) docRuns.set(r.lead_id, (docRuns.get(r.lead_id) ?? 0) + 1);
  const askedTwice = [...docRuns.values()].filter((n) => n > 1).length;
  const missing = new Map<string, number>();
  for (const r of runs) { const m = r.decision.match(/Falta: (.+)\.$/); if (m) for (const k of m[1].split(", ")) missing.set(k, (missing.get(k) ?? 0) + 1); }
  const advanced = leads.filter((l) => ["visita", "oferta", "ganado"].includes(l.status)).length;
  return {
    decided: decided.length, edited: edited.length, discarded: discarded.length, askedTwice, leadsWithDocRequests: docRuns.size, advanced, leads: leads.length,
    topMissing: [...missing.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3),
    edits: edited.slice(0, 6).map((r) => ({ before: (r.draft_original ?? "").slice(0, 700), after: (r.draft ?? "").slice(0, 700) })),
    enough: decided.length >= 5,
  };
}

export const SuggestionSchema = z.array(z.object({ title: z.string().min(3).max(120), evidence: z.string().min(10).max(400), instruction: z.string().min(5).max(300) })).max(3);

export const SUGGEST_SYSTEM = `Eres el agente de interesados de una inmobiliaria y propones como mucho 3 mejoras a tus propias instrucciones.
Te damos las instrucciones actuales y datos reales de lo que ha pasado (cambios que la agencia hace a tus borradores antes de enviarlos, documentos que faltan a menudo, interesados que avanzan).
Devuelve solo JSON: [{"title":…,"evidence":…,"instruction":…}]
- title: la mejora en pocas palabras («Pedir también la vida laboral»).
- evidence: por qué, con las cifras de los datos («En 6 de 9 casos faltó la vida laboral y hubo que pedirla otra vez»). Nunca inventes cifras.
- instruction: la frase exacta que se añadiría a las instrucciones.
- Solo criterios de solvencia, documentación, tono, rapidez o disponibilidad. Nunca origen, nacionalidad, sexo, edad, religión, discapacidad u otros rasgos protegidos.
- Si los datos no justifican ninguna mejora, devuelve [].`;

/* ------------------------------ Modo autónomo ------------------------------ */

/** Con el modo autónomo, todas las acciones son automáticas (salvo «revisar», que siempre va a una persona). */
export function effectiveAutonomy(a: { autonomous?: boolean; autonomy: Record<string, Autonomy> }, action: string): Autonomy {
  if (action === "revisar") return "aprobacion";
  return a.autonomous ? "automatico" : a.autonomy[action] ?? "aprobacion";
}

/** El interesado pide no ser contactado o está molesto: nunca se le responde en automático. */
const OPT_OUT = /\b(no (me )?(escrib|contact|llam)\w*|dejad de|deja de (escribir|llamar)|darme de baja|baja de (la )?lista|unsubscribe|stop (emailing|contacting)|spam|denunci\w*|acoso)\b/i;
export const wantsNoContact = (text: string | null | undefined) => !!text && OPT_OUT.test(text);

/**
 * Cuándo sale un envío automático: tras el plazo para deshacer y dentro del horario de envío (hora de Madrid).
 * `madridMinutes(d)` devuelve los minutos desde las 00:00 en Madrid del instante d (se inyecta para poder probarlo).
 */
export function nextSendTime(now: Date, o: { undoMinutes: number; from: string; to: string }, madridMinutes: (d: Date) => number): Date {
  const m = (t: string) => { const [h, mi] = t.slice(0, 5).split(":").map(Number); return h * 60 + mi; };
  const from = m(o.from), to = m(o.to);
  let at = new Date(now.getTime() + o.undoMinutes * 60_000);
  const cur = madridMinutes(at);
  if (cur < from) at = new Date(at.getTime() + (from - cur) * 60_000);
  else if (cur >= to) at = new Date(at.getTime() + (24 * 60 - cur + from) * 60_000);
  return at;
}

/** Límite de envío diario de Google por cuenta (Gmail personal 500, Workspace 2.000), con margen del 10 %. */
export function gmailDailyLimit(email: string) {
  return Math.floor((/@(gmail|googlemail)\.com$/i.test(email) ? 500 : 2000) * 0.9);
}

/** Tras cuántos errores seguidos de Google se paran los agentes solos. */
export const MAX_SEND_FAILURES = 3;

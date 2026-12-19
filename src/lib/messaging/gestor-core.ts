/**
 * Gestor IA (paso 7), parte pura: sin red ni base de datos, con tests.
 *
 * «La IA entiende, el código ejecuta»: antes de llamar a Claude, patrones fijos y plantillas.
 * - Patrones: lo que no necesita respuesta, temas legales, quejas, datos de otra persona y «ya funciona».
 * - Plantillas: acuse de recibo, cita del proveedor y cierre cuando el inquilino confirma.
 * - Claude solo para texto libre sin plantilla. Devuelve la respuesta y motivos de duda de una lista fija.
 * Después, las reglas de la agencia (decide) dicen si sale sola, queda como propuesta o la decide una persona.
 */
import { z } from "zod";
import { DOUBTS, type Doubt } from "@/lib/agency/decision-core";

export const UNDO_MINUTES = 5;

/** Qué acción del catálogo del Gestor IA (Ajustes › Reglas) es cada cosa. */
export type GestorAction = "responder_plantilla" | "responder_libre" | "legal" | "queja" | "datos_personales" | "verificar";
export type Intent = "sin_respuesta" | "legal" | "queja" | "datos_personales" | "verificar" | "cita" | "acuse" | "libre";

export type Ctx = {
  agency: string;
  subject: string;
  where: string | null;
  person: { name: string; role: string };
  /** ¿Ya le ha escrito el equipo o la IA en su conversación? */
  answeredBefore: boolean;
  order: { status: string; supplier: string | null; scheduled: string | null } | null;
  /** Últimos mensajes de su conversación, del más antiguo al más reciente. */
  history: { from: "persona" | "gestor"; text: string }[];
};

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

// Patrones fijos. Se comprueban en este orden: primero lo que siempre decide una persona.
const LEGAL = /\b(fianza|deposito|contrato|desahucio|abogad[oa]|denunci\w*|juicio|juzgado|demanda\w*|burofax|rescind\w*|indemniz\w*|clausula|preaviso|lau)\b/;
const QUEJA = /\b(verguenza|inaceptable|indignad[oa]|hart[oa]s?|estafa\w*|ocu|hoja de reclamaciones|reclamacion|inutiles?|incompetentes?|una mierda|me cago|amenaz\w*)\b/;
const DATOS = /\b(telefono|movil|numero|correo|email|e-mail|whatsapp|direccion)\b.{0,40}\b(del|de la|de los|de el)\b.{0,20}\b(propietari[oa]|duen[oa]|inquilin[oa]|fontaner[oa]|electricista|proveedor|tecnico|vecin[oa])\b/;
const YA_FUNCIONA = /\b(ya (funciona|esta arreglad[oa]|esta solucionad[oa]|va bien|no gotea|no sale agua)|todo (bien|perfecto|correcto) ya|solucionado|arreglado)\b/;
const CITA = /\b(cuando (viene|vendra|vienen|pasa|pasara)|a que hora|que dia (viene|vendra)|hora de la visita|cuando llega)\b/;
const SOLO_CORTESIA = /^(?:(?:ok|okay|vale+|perfecto|genial|gracias|muchas gracias|mil gracias|de acuerdo|entendido|recibido|estupendo|bien|un saludo|saludos|👍|🙏|👌|😊)[\s.!¡,]*)+$/u;

/** Qué es el mensaje, solo con patrones. «libre» quiere decir que hace falta entenderlo (Claude). */
export function classify(body: string, ctx: Pick<Ctx, "order" | "answeredBefore">): Intent {
  const t = norm(body);
  if (!t) return "sin_respuesta";
  if (LEGAL.test(t)) return "legal";
  if (QUEJA.test(t)) return "queja";
  if (DATOS.test(t)) return "datos_personales";
  if (t.length <= 40 && SOLO_CORTESIA.test(t)) return "sin_respuesta";
  if (YA_FUNCIONA.test(t) && ctx.order && ["hecha", "programada", "aprobada"].includes(ctx.order.status)) return "verificar";
  if (CITA.test(t) && ctx.order?.status === "programada" && ctx.order.scheduled) return "cita";
  if (!ctx.answeredBefore && !ctx.order) return "acuse";
  return "libre";
}

const first = (name: string) => name.trim().split(/\s+/)[0] || name;
const fecha = (iso: string) => new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(iso));

/** Plantillas para lo habitual. Sin IA y siempre igual: así se pueden revisar y traducir. */
export const TEMPLATES = {
  acuse: (c: Ctx) => `Hola, ${first(c.person.name)}. Hemos recibido tu aviso${c.subject ? ` sobre «${c.subject}»` : ""}. Lo estamos mirando y te escribimos en cuanto tengamos a alguien asignado. ${c.agency}.`,
  cita: (c: Ctx) => `Hola, ${first(c.person.name)}. ${c.order?.supplier ?? "El técnico"} tiene la visita el ${fecha(c.order!.scheduled!)}. Si te va mal, dínoslo y buscamos otra hora.`,
  verificar: (c: Ctx) => `¡Qué bien, ${first(c.person.name)}! Gracias por confirmarlo. Damos el trabajo por terminado; si vuelve a pasar, escríbenos por aquí.`,
} satisfies Record<string, (c: Ctx) => string>;

/** Nota para el equipo cuando la IA no responde y lo decide una persona. */
export function personaNote(intent: "legal" | "queja" | "datos_personales", name: string) {
  const n = first(name);
  return {
    legal: `${n} pregunta por un tema legal (fianza, contrato…). Lo responde una persona: Urbalens informa, no asesora.`,
    queja: `${n} está molesto o se queja. Mejor que le responda una persona.`,
    datos_personales: `${n} pide los datos de contacto de otra persona. Eso solo lo decide una persona.`,
  }[intent];
}

export type Step =
  | { kind: "nada"; intent: Intent; note: string }
  | { kind: "persona"; intent: Intent; action: GestorAction; note: string }
  | { kind: "plantilla"; intent: Intent; action: GestorAction; reply: string }
  | { kind: "ia"; intent: Intent; action: GestorAction };

/** El primer paso, sin IA. Si devuelve «ia», hace falta Claude para redactar. */
export function plan(body: string, ctx: Ctx): Step {
  const intent = classify(body, ctx);
  switch (intent) {
    case "sin_respuesta": return { kind: "nada", intent, note: `No hace falta responder a ${first(ctx.person.name)}: es un mensaje de cortesía.` };
    case "legal": case "queja": case "datos_personales": return { kind: "persona", intent, action: intent, note: personaNote(intent, ctx.person.name) };
    case "verificar": return { kind: "plantilla", intent, action: "verificar", reply: TEMPLATES.verificar(ctx) };
    case "cita": return { kind: "plantilla", intent, action: "responder_plantilla", reply: TEMPLATES.cita(ctx) };
    case "acuse": return { kind: "plantilla", intent, action: "responder_plantilla", reply: TEMPLATES.acuse(ctx) };
    default: return { kind: "ia", intent, action: "responder_libre" };
  }
}

/* ------------------------------ Claude: solo texto libre ------------------------------ */

export const GESTOR_SYSTEM = `Eres el Gestor IA de una agencia inmobiliaria española. Respondes a una sola persona de un caso (inquilino, propietario, residente o proveedor) por su canal.
Reglas:
- Español claro y cercano, de tú, frases cortas. Máximo 90 palabras. Firma solo si la plantilla lo pide (no firmes).
- Solo información del caso que te damos. No inventes fechas, importes ni nombres.
- Nunca des el teléfono, el correo ni la dirección de otra persona del caso.
- No des asesoramiento jurídico. Si preguntan por fianza, contrato o temas legales, no respondas: marca el tema «legal».
- Si dudas, no rellenes: marca el motivo de duda.
Devuelve SOLO un objeto JSON:
{"tema":"normal"|"legal"|"queja"|"datos_personales","respuesta":string|null,"dudas":[motivos]}
Motivos posibles: ${Object.keys(DOUBTS).join(", ")}.
Si el tema no es «normal», «respuesta» va a null.`;

export const GestorOut = z.object({
  tema: z.enum(["normal", "legal", "queja", "datos_personales"]).catch("normal"),
  respuesta: z.string().trim().max(1200).nullable().catch(null),
  dudas: z.array(z.string()).max(6).catch([]).transform((d) => d.filter((x): x is Doubt => x in DOUBTS)),
});
export type GestorOut = z.infer<typeof GestorOut>;

/** Lo que se le pasa a Claude: el caso y la conversación con esa persona, sin datos de contacto de nadie. */
export function gestorPrompt(body: string, ctx: Ctx) {
  const o = ctx.order;
  return [
    `Agencia: ${ctx.agency}`,
    `Caso: ${ctx.subject}${ctx.where ? ` · ${ctx.where}` : ""}`,
    `Persona: ${first(ctx.person.name)} (${ctx.person.role})`,
    o ? `Trabajo: ${o.status}${o.supplier ? ` · proveedor ${o.supplier}` : ""}${o.scheduled ? ` · cita ${fecha(o.scheduled)}` : ""}` : "Trabajo: aún no hay proveedor asignado",
    "Conversación (de más antigua a más reciente):",
    ...ctx.history.slice(-12).map((h) => `${h.from === "persona" ? first(ctx.person.name) : "Gestor"}: ${h.text.slice(0, 600)}`),
    `Último mensaje de ${first(ctx.person.name)}: ${body.slice(0, 2000)}`,
  ].join("\n");
}

/** Convierte la salida de Claude en un paso. Si no se puede leer, lo decide una persona. */
export function fromModel(raw: string, ctx: Ctx): Step & { doubts: Doubt[] } {
  let out: GestorOut;
  try {
    const s = raw.indexOf("{"), e = raw.lastIndexOf("}");
    out = GestorOut.parse(JSON.parse(raw.slice(s, e + 1)));
  } catch {
    return { kind: "persona", intent: "libre", action: "responder_libre", note: `No se ha podido preparar una respuesta para ${first(ctx.person.name)}. Respóndele tú.`, doubts: ["falta_dato"] };
  }
  if (out.tema !== "normal") return { kind: "persona", intent: out.tema, action: out.tema, note: personaNote(out.tema, ctx.person.name), doubts: out.dudas };
  if (!out.respuesta) return { kind: "persona", intent: "libre", action: "responder_libre", note: `El Gestor IA no sabe qué responder a ${first(ctx.person.name)}.`, doubts: out.dudas.length ? out.dudas : ["falta_dato"] };
  return { kind: "plantilla", intent: "libre", action: "responder_libre", reply: out.respuesta, doubts: out.dudas };
}

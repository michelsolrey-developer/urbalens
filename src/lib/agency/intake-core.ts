/* Alta rápida: qué entiende la IA de una llamada o visita y qué se crea con ello (puro: tiene tests). */
import { z } from "zod";

const text = (max: number) => z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null), z.string().nullable());
const money = z.preprocess((v) => {
  if (typeof v === "number") return v > 0 ? Math.round(v) : null;
  if (typeof v === "string") { const n = Number(v.replace(/[^\d]/g, "")); return n > 0 ? n : null; }
  return null;
}, z.number().nullable());

export const INTAKE_ROLES = ["propietario", "comprador", "inquilino", "otro"] as const;
export type IntakeRole = (typeof INTAKE_ROLES)[number];

/** Lo que devuelve la IA. Todo es opcional: solo lo que se dijo. */
export const IntakeSchema = z.object({
  rol: z.preprocess((v) => (INTAKE_ROLES as readonly string[]).includes(v as string) ? v : null, z.enum(INTAKE_ROLES).nullable()),
  operacion: z.preprocess((v) => (v === "venta" || v === "alquiler" ? v : null), z.enum(["venta", "alquiler"]).nullable()),
  nombre: text(120),
  telefono: text(40),
  email: text(160),
  direccion: text(200),
  planta: text(10),
  puerta: text(10),
  precio: money,
  presupuesto: money,
  zona: text(120),
  cita_fecha: z.preprocess((v) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null), z.string().nullable()),
  cita_hora: z.preprocess((v) => (typeof v === "string" && /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, "0") : null), z.string().nullable()),
  nota: text(1000),
});
export type Intake = z.infer<typeof IntakeSchema>;

/** Instrucciones para la IA: hoy, el día de la semana y el tipo elegido (si lo hay) para resolver «el jueves». */
export function intakePrompt(today: string, weekday: string, role: IntakeRole | null) {
  return `Eres el asistente de una inmobiliaria en España. Un agente te pasa lo que le acaban de contar por teléfono, en la oficina o en un mensaje de un portal.
Extrae SOLO lo que aparece en el texto. Si un dato no está, usa null. No inventes nombres, teléfonos, direcciones ni precios.
Hoy es ${weekday} ${today} (hora de Madrid). Convierte «mañana», «el jueves», «el 12» a fecha AAAA-MM-DD; si no hay fecha clara, null.
${role ? `El agente ha indicado que la persona es: ${role}.` : "Deduce el papel: propietario (quiere vender o alquilar su vivienda), comprador o inquilino (busca vivienda)."}
- direccion: calle y número tal como se dijo, con la ciudad solo si se dijo (sin planta ni puerta).
- planta y puerta por separado («3º 1ª» → planta "3", puerta "1"; «bajos» → planta "BJ"; «ático» → planta "AT").
- precio: lo que pide el propietario, en euros. presupuesto: lo que puede pagar un comprador o inquilino.
- zona: barrio o zona que busca un comprador o inquilino.
- nota: lo demás que sea útil para el agente, en una o dos frases.
Responde SOLO con un objeto JSON con esta forma exacta:
{"rol": "propietario"|"comprador"|"inquilino"|"otro"|null, "operacion": "venta"|"alquiler"|null, "nombre": string|null, "telefono": string|null, "email": string|null, "direccion": string|null, "planta": string|null, "puerta": string|null, "precio": number|null, "presupuesto": number|null, "zona": string|null, "cita_fecha": string|null, "cita_hora": "HH:MM"|null, "nota": string|null}`;
}

/** Tipo de oportunidad según el papel: el propietario es una captación; el resto, una búsqueda. */
export function leadKind(rol: IntakeRole | null, operacion: Intake["operacion"]): "propietario" | "comprador" | "inquilino" | null {
  if (rol === "propietario") return "propietario";
  if (rol === "inquilino" || (rol === null && operacion === "alquiler")) return "inquilino";
  if (rol === "comprador" || (rol === null && operacion === "venta")) return "comprador";
  return null;
}

/** Operación del inmueble a partir de lo dicho (por defecto, venta). */
export const assetOperation = (i: Pick<Intake, "operacion" | "rol">) => (i.operacion === "alquiler" || i.rol === "inquilino" ? "alquiler" : "venta");

/** Solo los propietarios traen un inmueble a la cartera; los compradores e inquilinos, una búsqueda. */
export const bringsProperty = (i: Pick<Intake, "rol" | "direccion">) => !!i.direccion && (i.rol === "propietario" || i.rol === null);

/** Texto de la visita para la agenda. */
export function visitBody(i: Pick<Intake, "nombre" | "rol" | "nota">) {
  const who = i.nombre ? `con ${i.nombre}` : "";
  const what = i.rol === "propietario" ? "Visita de captación" : "Visita";
  return [what, who].filter(Boolean).join(" ");
}

/** «AAAA-MM-DD» + «HH:MM» en Madrid → instante ISO, a partir del inicio del día en Madrid. */
export function madridAt(dayStartIso: string, hhmm: string | null): string {
  const [h, m] = (hhmm ?? "10:00").split(":").map(Number);
  return new Date(new Date(dayStartIso).getTime() + ((h || 0) * 60 + (m || 0)) * 60_000).toISOString();
}

/**
 * Reglas de la mensajería triangular: tokens de enlace, quién ve cada mensaje, teléfonos, oficios, sugerencia de
 * proveedor y avisos. Pura salvo el hash (node:crypto). Pruebas en messaging.test.ts.
 */
import { createHash, randomBytes } from "node:crypto";

export type Role = "inquilino" | "propietario" | "residente" | "proveedor" | "otro";
export type Channel = "whatsapp" | "email" | "enlace";
export type Direction = "entrante" | "saliente" | "interno" | "sistema";
export type MessageStatus = "borrador" | "aprobacion" | "programado" | "en_cola" | "enviado" | "entregado" | "leido" | "fallido" | "recibido";

/** Token del enlace personal: 24 bytes aleatorios. En la base de datos solo se guarda su SHA-256. */
export const newToken = () => randomBytes(24).toString("base64url");
export const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");
export const validTokenShape = (t: string) => /^[A-Za-z0-9_-]{32}$/.test(t);

/** Referencia corta del caso (sin letras que se confunden), para el asunto de los correos. */
export function newRef(rand: () => number = Math.random) {
  const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: 6 }, () => A[Math.floor(rand() * A.length)]).join("");
}
export const refTag = (ref: string) => `[Ref ${ref}]`;
export const refInSubject = (subject: string) => subject.match(/\[Ref ([A-HJ-NP-Z2-9]{6})\]/)?.[1] ?? null;

/** Teléfono a formato internacional E.164. Sin prefijo, se asume España (+34). null si no parece un teléfono. */
export function normalizePhone(raw: string | null | undefined, cc = "34"): string | null {
  if (!raw) return null;
  let d = raw.trim().replace(/[\s().-]/g, "");
  if (d.startsWith("00")) d = `+${d.slice(2)}`;
  if (!d.startsWith("+")) d = /^[6789]\d{8}$/.test(d) ? `+${cc}${d}` : `+${d}`;
  return /^\+[1-9]\d{6,14}$/.test(d) ? d : null;
}
export const maskPhone = (p: string | null) => (p ? `${p.slice(0, 3)} ··· ${p.slice(-3)}` : null);

export type Viewer = { kind: "equipo" } | { kind: "participante"; id: string };
type Visible = { direction: Direction; lane_participant_id: string | null; status: MessageStatus };

/**
 * Quién ve un mensaje. El equipo lo ve todo. Un participante solo ve su carril, nunca las notas internas ni lo que
 * aún no se ha enviado (borradores, pendientes de aprobar o programados para poder deshacerlos).
 */
export function visibleTo(m: Visible, v: Viewer) {
  if (v.kind === "equipo") return true;
  if (m.direction === "interno" || m.lane_participant_id !== v.id) return false;
  // «programado»: lo ha enviado el Gestor IA pero aún se puede deshacer; la persona lo ve al pasar ese rato.
  return m.status !== "borrador" && m.status !== "aprobacion" && m.status !== "programado" && m.status !== "fallido";
}

/** WhatsApp solo admite texto libre 24 h después del último mensaje de la persona; fuera, plantilla aprobada. */
export const inWaWindow = (p: { wa_window_until: string | null }, now = new Date()) => !!p.wa_window_until && Date.parse(p.wa_window_until) > now.getTime();
/** Avisar de un mensaje nuevo como mucho una vez cada 10 minutos por persona. */
export const shouldNotify = (p: { last_notified_at: string | null }, now = new Date(), minutes = 10) => !p.last_notified_at || now.getTime() - Date.parse(p.last_notified_at) >= minutes * 60_000;

export const TRADES = {
  fontaneria: "Fontanería", electricidad: "Electricidad", cerrajeria: "Cerrajería", climatizacion: "Climatización y calderas",
  electrodomesticos: "Electrodomésticos", carpinteria: "Carpintería", persianas: "Persianas", cristaleria: "Cristalería",
  pintura: "Pintura", albanileria: "Albañilería", humedades: "Humedades e impermeabilización", plagas: "Control de plagas",
  limpieza: "Limpieza", ascensores: "Ascensores", jardineria: "Jardinería", otros: "Otros",
} as const;
export type Trade = keyof typeof TRADES;
export const isTrade = (t: string): t is Trade => t in TRADES;

const KEYWORDS: [Trade, RegExp][] = [
  ["fontaneria", /fuga|gotea|goteo|grifo|tuber|desag[uü]e|atasc|wc|inodoro|cisterna|agua|ducha|plato de ducha|fregadero|termo/i],
  ["electricidad", /luz|enchuf|cortocircuito|diferencial|plomos|cuadro el[eé]ctrico|bombilla|el[eé]ctric/i],
  ["cerrajeria", /cerradura|llave|bombín|bombin|puerta no abre|cerrajer|me he quedado fuera/i],
  ["climatizacion", /caldera|calefacci|aire acondicionado|radiador|agua caliente|split|bomba de calor/i],
  ["electrodomesticos", /lavadora|nevera|frigor|horno|vitro|lavavajillas|microondas|campana/i],
  ["persianas", /persiana|toldo/i],
  ["cristaleria", /cristal|ventana rota|vidrio/i],
  ["humedades", /humedad|moho|filtraci|gotera/i],
  ["plagas", /cucaracha|rata|rat[oó]n|chinche|plaga|termita/i],
  ["ascensores", /ascensor/i],
  ["carpinteria", /puerta|armario|madera|bisagra/i],
  ["pintura", /pintur|pintar|desconch/i],
  ["albanileria", /grieta|azulejo|baldosa|techo|tabique|obra/i],
];
/** Oficio probable a partir del texto (respaldo rápido; la IA afina después). */
export const guessTrade = (text: string): Trade => KEYWORDS.find(([, re]) => re.test(text))?.[0] ?? "otros";
const URGENT = /urgente|inund|no hay agua|sin agua|sin luz|sin calefacci|olor a gas|gas|cortocircuito|humo|fuego|incendi|me he quedado fuera|no puedo entrar|cerradura rota/i;
export const looksUrgent = (text: string) => URGENT.test(text);

export type SupplierLite = { id: string; name: string; trades: string[]; zones: string[]; active: boolean; rating: number | null; jobs_done: number };
const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Proveedores para un trabajo, mejor primero: oficio, zona, valoración y experiencia. Solo activos y del oficio. */
export function suggestSuppliers(list: SupplierLite[], want: { trade: Trade; zone?: string | null }, max = 3) {
  const zone = want.zone ? norm(want.zone) : null;
  return list
    .filter((s) => s.active && (s.trades.includes(want.trade) || (want.trade === "otros" && s.trades.length === 0)))
    .map((s) => {
      const zoneHit = !!zone && s.zones.some((z) => zone.includes(norm(z)) || norm(z).includes(zone));
      const score = (zoneHit ? 50 : s.zones.length === 0 ? 20 : 0) + (s.rating ?? 3.5) * 8 + Math.min(s.jobs_done, 50) / 5;
      return { ...s, zoneHit, score };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
    .slice(0, max);
}

/** Texto de un evento del sistema para cada carril (sin datos que esa parte no deba ver). */
export function eventText(ev: "cita" | "hecha" | "verificada" | "presupuesto" | "aprobado" | "enviada" | "cancelada", o: { when?: string | null; amount?: number | null }, for_: "cliente" | "proveedor" | "equipo") {
  const when = o.when ? new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(o.when)) : "";
  const eur = o.amount != null ? `${o.amount.toLocaleString("es-ES", { maximumFractionDigits: 2 })} €` : "";
  switch (ev) {
    case "cita": return for_ === "proveedor" ? `Cita confirmada: ${when}.` : for_ === "cliente" ? `Visita del técnico confirmada: ${when}.` : `Cita fijada: ${when}.`;
    case "hecha": return for_ === "cliente" ? "El técnico ha marcado el trabajo como hecho. ¿Está resuelto?" : "Trabajo marcado como hecho.";
    case "verificada": return for_ === "proveedor" ? "El trabajo se ha dado por resuelto. Gracias." : "Incidencia resuelta.";
    case "presupuesto": return `Presupuesto recibido: ${eur}.`;
    case "aprobado": return for_ === "proveedor" ? `Presupuesto aprobado (${eur}). Propón franjas para la visita.` : `Presupuesto aprobado: ${eur}.`;
    case "enviada": return for_ === "proveedor" ? "Tienes un trabajo nuevo. Ábrelo para aceptarlo o rechazarlo." : "Orden enviada al proveedor.";
    case "cancelada": return for_ === "proveedor" ? "Este trabajo se ha cancelado. No hace falta que vayas." : "Orden cancelada.";
  }
}

/* ------------------------------ Proveedores ------------------------------ */

const clip = (s: string | null | undefined, max: number) => s?.trim().slice(0, max) || null;

export type SupplierInput = {
  name: string; company?: string | null; trades: string[]; zones: string[]; phone?: string | null; email?: string | null;
  channel?: Channel; fee?: number | null; notes?: string | null;
};

/** Valida y normaliza lo que llega del formulario. Devuelve la fila o lanza un error legible. */
export function supplierRow(i: SupplierInput) {
  const name = i.name.trim();
  if (name.length < 2) throw new Error("Escribe el nombre del proveedor.");
  const trades = [...new Set(i.trades.filter(isTrade))];
  if (!trades.length) throw new Error("Elige al menos un oficio.");
  const zones = [...new Set(i.zones.map((z) => z.trim()).filter(Boolean))].slice(0, 30).map((z) => z.slice(0, 80));
  const phone = i.phone?.trim() ? normalizePhone(i.phone) : null;
  if (i.phone?.trim() && !phone) throw new Error("El teléfono no parece válido.");
  const email = clip(i.email, 200)?.toLowerCase() ?? null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("El correo no parece válido.");
  const channel: Channel = i.channel ?? "enlace";
  if (channel === "whatsapp" && !phone) throw new Error("Para avisar por WhatsApp hace falta su móvil.");
  if (channel === "email" && !email) throw new Error("Para avisar por correo hace falta su correo.");
  const fee = i.fee != null && Number.isFinite(i.fee) && i.fee >= 0 ? Math.round(i.fee * 100) / 100 : null;
  return { name: name.slice(0, 160), company: clip(i.company, 160), trades, zones, phone, email, preferred_channel: channel, callout_fee: fee, notes: clip(i.notes, 1000) };
}

/* ------------------------------ Bandeja ------------------------------ */

export type Bucket = "te_necesita" | "esperando" | "en_marcha";
export type CaseSignals = {
  needsReply: boolean; pendingApproval: number; failed: number; stepPending?: number;
  order: { status: string } | null; last: { direction: string; who: string | null } | null;
};
export type CaseState = { bucket: Bucket; label: string; tone: "no" | "warn" | "ok" | "" };

/**
 * En qué grupo de la bandeja va un caso y qué etiqueta lleva. Sin IA: solo con lo que ya está registrado.
 * Primero lo que necesita a una persona, después lo que espera a otro y, por último, lo que avanza solo.
 */
export function caseState(s: CaseSignals): CaseState {
  const o = s.order?.status ?? null;
  if (s.failed) return { bucket: "te_necesita", label: "Mensaje sin entregar", tone: "no" };
  if (s.needsReply) return { bucket: "te_necesita", label: s.last?.who ? `Responder a ${s.last.who.split(" ")[0]}` : "Por responder", tone: "no" };
  if (o === "rechazada") return { bucket: "te_necesita", label: "Buscar otro proveedor", tone: "no" };
  if (s.pendingApproval) return { bucket: "te_necesita", label: s.pendingApproval > 1 ? `${s.pendingApproval} mensajes por aprobar` : "Mensaje por aprobar", tone: "warn" };
  if (s.stepPending) return { bucket: "te_necesita", label: "Paso del trabajo por confirmar", tone: "warn" };
  if (o === "presupuestada") return { bucket: "te_necesita", label: "Presupuesto por aprobar", tone: "warn" };
  if (o === "hecha") return { bucket: "te_necesita", label: "Comprobar el trabajo", tone: "warn" };
  if (o === "enviada" || o === "aceptada") return { bucket: "esperando", label: "Esperando al proveedor", tone: "" };
  if (!o && s.last?.direction === "saliente") return { bucket: "esperando", label: s.last.who ? `Esperando a ${s.last.who.split(" ")[0]}` : "Esperando respuesta", tone: "" };
  if (o === "aprobada") return { bucket: "en_marcha", label: "Presupuesto aprobado", tone: "ok" };
  if (o === "programada") return { bucket: "en_marcha", label: "Cita programada", tone: "ok" };
  if (o === "verificada") return { bucket: "en_marcha", label: "Resuelto, por cerrar", tone: "ok" };
  if (o === "borrador") return { bucket: "en_marcha", label: "Encargo en borrador", tone: "" };
  if (o === "cancelada") return { bucket: "en_marcha", label: "Encargo cancelado", tone: "" };
  return { bucket: "en_marcha", label: "En curso", tone: "" };
}

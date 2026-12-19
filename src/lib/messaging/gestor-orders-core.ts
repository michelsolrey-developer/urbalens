/**
 * Gestor IA · órdenes de trabajo (parte pura, con tests).
 *
 * Lee lo que escribe cada persona del caso y, si encaja con un paso de la orden, lo propone:
 * - Inquilino: «ya funciona» (cerrar), «sigue igual» (no está resuelto) y elegir la cita.
 * - Proveedor: acepto, presupuesto con importe, rechazo, trabajo hecho y fecha de la visita.
 * - Propietario: sí o no al presupuesto que espera su visto bueno.
 * Primero patrones fijos; Claude solo da una pista para texto libre, y la pista se comprueba aquí contra el
 * propio texto (el importe tiene que aparecer escrito; la fecha, también). Ante la duda, no hay paso.
 */
import type { Actor, Slot, WOAction, WOStatus } from "./workorder-core";

export const TZ = "Europe/Madrid";

/** Lo que el Gestor IA puede proponer en una orden. Además de las acciones de la orden, tres compuestas. */
export type OrderMove = WOAction | "cerrar" | "aprobar_propietario" | "rechazo_propietario" | "pedir_propietario";
/** La regla de Ajustes › Reglas de la IA que decide cada paso. */
export type OrderRule = "verificar" | "reabrir" | "registrar_proveedor" | "registrar_propietario" | "proponer_cita" | "presupuesto";

export type OrderCtx = {
  status: WOStatus; needs_quote: boolean; quote_amount: number | null; slots: Slot[]; scheduled_start: string | null;
  /** El presupuesto está esperando el visto bueno del propietario (incidencia en «aprobacion»). */
  ownerPending: boolean;
  supplier: string | null;
};
export type OrderStep = {
  move: OrderMove; rule: OrderRule; amount?: number; slot?: Slot;
  /** Motivo para la persona: qué ha leído y por qué propone este paso. */
  reason: [string, string];
  /** Algo hace que no deba ir solo, aunque la regla lo permita (p. ej. una fecha sin franjas del proveedor). */
  confirm?: [string, string];
};

export const MOVE_LABEL: Record<OrderMove, [string, string]> = {
  enviar: ["Enviar al proveedor", "Send to supplier"], aceptar: ["Aceptar el trabajo", "Accept the job"], rechazar: ["Rechazar el trabajo", "Decline the job"],
  presupuestar: ["Registrar el presupuesto", "Record the quote"], aprobar: ["Aprobar el presupuesto", "Approve the quote"],
  proponer_franjas: ["Proponer franjas", "Propose slots"], programar: ["Fijar la cita", "Book the visit"], hecha: ["Marcar como hecho", "Mark as done"],
  verificar: ["Confirmar que está resuelto", "Confirm it's fixed"], no_resuelto: ["Marcar que no está resuelto", "Mark as not fixed"], cancelar: ["Cancelar la orden", "Cancel the order"],
  cerrar: ["Marcar como hecho y cerrar", "Mark done and close"], aprobar_propietario: ["Aprobar el presupuesto (lo ha aprobado el propietario)", "Approve the quote (owner said yes)"],
  rechazo_propietario: ["Anotar que el propietario no lo aprueba", "Record that the owner said no"], pedir_propietario: ["Pedir el visto bueno al propietario", "Ask the owner to approve"],
};

export const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();

/* ------------------------------ Patrones ------------------------------ */

const NEG = /\b(no (puedo|me va|me viene|estare|estoy|podre|llego)|imposible|cancel\w*)\b/;
const YA_FUNCIONA = /\b(ya (funciona|va|esta arreglad[oa]|esta solucionad[oa]|va bien|no gotea|no sale agua|tengo agua|hay agua caliente|enciende)|todo (bien|perfecto|correcto)( ya)?|funciona (perfecto|bien|todo)|solucionado|arreglado)\b/;
const NO_RESUELTO = /\b(sigue (igual|sin (funcionar|arreglar|agua|luz|encender)|goteando|saliendo|fallando|roto|rota)|vuelve a (gotear|salir|fallar|pasar|estropearse)|no (esta|ha quedado|quedo) (arreglad[oa]|bien|resuelt[oa]|solucionad[oa])|otra vez (igual|lo mismo|gotea|falla)|no funciona|no se ha arreglado)\b/;
const ACEPTA = /\b(acepto|aceptado|me lo quedo|me encargo|cuenta conmigo|lo cojo|lo hago yo|de acuerdo,? (lo hago|me encargo|voy))\b/;
const RECHAZA = /\b(no (puedo (hacerlo|cogerlo|encargarme|asumirlo)|me encargo|lo cojo|trabajo (esa zona|eso)|hago (eso|ese tipo))|rechazo|no me es posible|no tengo (hueco|disponibilidad) (en|hasta) (semanas|un mes))\b/;
const HECHO = /\b(terminado|acabado|finalizado|trabajo hecho|ya (esta|lo he|he) (hecho|arreglado|terminado|reparado|acabado|cambiado)|he (terminado|acabado)|reparacion (hecha|terminada)|listo,? (ya|todo))\b/;
const SI_PROP = /^(si|vale|ok|okay|adelante|de acuerdo|aprobado|apruebo|perfecto|conforme|sin problema|claro)\b/;
const SI_PROP_ANY = /\b(lo apruebo|apruebo el presupuesto|adelante con (el|la|ello)|podeis seguir|que lo haga|dale)\b/;
const NO_PROP = /\b(no (lo )?apruebo|no estoy de acuerdo|no me (parece|convence)|(demasiado|muy|bastante) caro|pedid otro presupuesto|otro presupuesto|prefiero otro|no,? gracias)\b|^no\b/;

/* ------------------------------ Importes ------------------------------ */

/**
 * El importe escrito en el mensaje, en euros. Solo si hay uno (o todos iguales): con varios distintos no se
 * adivina cuál es el bueno. «1.250 €», «380 euros», «380€ con IVA», «450,50 eur».
 */
export function parseAmount(text: string): number | null {
  const t = text.toLowerCase();
  const re = /(\d{1,3}(?:[.\s]\d{3})+(?:,\d{1,2})?|\d+(?:[.,]\d{1,2})?)\s*(?:€|eur\b|euros?\b)/g;
  const found = new Set<number>();
  for (const m of t.matchAll(re)) {
    let s = m[1].replace(/\s/g, "");
    if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(s)) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(",", ".");
    const n = Number(s);
    if (Number.isFinite(n) && n > 0 && n <= 1_000_000) found.add(Math.round(n * 100) / 100);
  }
  return found.size === 1 ? [...found][0] : null;
}

/* ------------------------------ Fechas y horas (Madrid) ------------------------------ */

type YMD = { y: number; m: number; d: number };
const parts = (date: Date) => {
  const f = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "short" }).formatToParts(date);
  const g = (k: string) => f.find((p) => p.type === k)?.value ?? "";
  return { y: +g("year"), m: +g("month"), d: +g("day"), h: +g("hour"), mi: +g("minute"), wd: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(g("weekday")) };
};
/** Fecha y hora de Madrid → instante (tiene en cuenta el horario de verano). */
export function madrid(y: number, m: number, d: number, h: number, mi: number): Date {
  let t = Date.UTC(y, m - 1, d, h, mi);
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(t));
    const diff = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - Date.UTC(y, m - 1, d, h, mi);
    t -= diff;
  }
  return new Date(t);
}
const addDays = (x: YMD, n: number): YMD => { const d = new Date(Date.UTC(x.y, x.m - 1, x.d + n)); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; };
const sameDay = (a: YMD, b: YMD) => a.y === b.y && a.m === b.m && a.d === b.d;
const validDate = (x: YMD) => { const d = new Date(Date.UTC(x.y, x.m - 1, x.d)); return d.getUTCMonth() === x.m - 1 && d.getUTCDate() === x.d; };

const WEEKDAYS = ["domingo", "lunes", "martes", "miercoles", "jueves", "viernes", "sabado"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const ORDINAL: Record<string, number> = { primera: 0, "1a": 0, segunda: 1, "2a": 1, tercera: 2, "3a": 2 };

export type When = { day: YMD | null; time: { h: number; mi: number } | null; end: { h: number; mi: number } | null; period: "manana" | "tarde" | null; ordinal: number | null };

/**
 * Lo que el mensaje dice sobre cuándo. Devuelve `null` si es ambiguo (dos días o dos horas distintas, una
 * negación, una hora que puede ser de mañana o de tarde) o si no dice nada de cuándo.
 */
export function parseWhen(text: string, now: Date): When | null {
  const t = norm(text).replace(/[¿?¡!]/g, " ");
  if (NEG.test(t)) return null;
  const today: YMD = (({ y, m, d }) => ({ y, m, d }))(parts(now));
  const todayWd = parts(now).wd;
  const days: YMD[] = [];
  const push = (x: YMD | null) => { if (x && validDate(x) && !days.some((d) => sameDay(d, x))) days.push(x); };

  // «por la mañana» y «de la mañana» son la franja, no el día de mañana.
  const t2 = t.replace(/\b(por|de|a) la manana\b/g, " $1 la_manana ").replace(/\b(por|de|a) la tarde\b/g, " $1 la_tarde ").replace(/\besta manana\b/g, " esta_manana ");
  if (/\bpasado manana\b/.test(t2)) push(addDays(today, 2));
  else if (/\bmanana\b/.test(t2)) push(addDays(today, 1));
  if (/\bhoy\b/.test(t2) || /\besta (tarde|manana)\b/.test(t)) push(today);

  let weekday: number | null = null;
  for (const [i, w] of WEEKDAYS.entries()) if (new RegExp(`\\b${w}\\b`).test(t2)) { if (weekday != null && weekday !== i) return null; weekday = i; }

  let explicit: YMD | null = null;
  const dm = t2.match(/\b(\d{1,2}) de (enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre)\b/);
  const sl = t2.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{2,4}))?\b/);
  const dd = t2.match(/\b(?:el )?dia (\d{1,2})\b/) ?? (weekday != null ? t2.match(new RegExp(`\\b${WEEKDAYS[weekday]} (\\d{1,2})\\b`)) : null);
  const resolve = (d: number, m: number, y?: number): YMD => {
    let x: YMD = { y: y ?? today.y, m, d };
    if (!y && Date.UTC(x.y, x.m - 1, x.d) < Date.UTC(today.y, today.m - 1, today.d)) x = { ...x, y: x.y + 1 };
    return x;
  };
  if (dm) explicit = resolve(+dm[1], MONTHS.indexOf(dm[2]) + 1);
  else if (sl) explicit = resolve(+sl[1], +sl[2], sl[3] ? (+sl[3] < 100 ? 2000 + +sl[3] : +sl[3]) : undefined);
  else if (dd) {
    const d = +dd[1];
    let x: YMD = { y: today.y, m: today.m, d };
    if (d < today.d) x = today.m === 12 ? { y: today.y + 1, m: 1, d } : { y: today.y, m: today.m + 1, d };
    explicit = x;
  }
  if (explicit) {
    if (!validDate(explicit)) return null;
    // «el jueves 21» tiene que ser jueves.
    if (weekday != null && new Date(Date.UTC(explicit.y, explicit.m - 1, explicit.d)).getUTCDay() !== weekday) return null;
    push(explicit);
  } else if (weekday != null) {
    const ahead = (weekday - todayWd + 7) % 7;
    push(addDays(today, ahead === 0 ? 0 : ahead));
  }
  if (days.length > 1) return null;

  // Horas: «a las 10», «10:30», «10h», «a las 5 de la tarde», «entre las 10 y las 12».
  const period: When["period"] = /\b(la_manana|esta_manana|primera hora)\b/.test(t2) ? "manana" : /\b(la_tarde|esta tarde|mediodia)\b/.test(t2) ? "tarde" : null;
  const toTime = (h: number, mi: number) => {
    if (h > 23 || mi > 59) return "bad" as const;
    if (h >= 1 && h <= 7 && period !== "manana") {
      if (period === "tarde" || h <= 6) h += 12; else return "bad" as const; // «a las 7» sin más: ¿de la mañana o de la tarde?
    }
    if (period === "tarde" && h < 12) h += 12;
    return { h, mi };
  };
  const range = t2.match(/\bentre las (\d{1,2})(?:[:.](\d{2}))? y las (\d{1,2})(?:[:.](\d{2}))?/) ?? t2.match(/\bde (\d{1,2})(?:[:.](\d{2}))? a (\d{1,2})(?:[:.](\d{2}))?\b/);
  let time: When["time"] = null, end: When["end"] = null;
  if (range) {
    const a = toTime(+range[1], +(range[2] ?? 0)), b = toTime(+range[3], +(range[4] ?? 0));
    if (a === "bad" || b === "bad" || b.h * 60 + b.mi <= a.h * 60 + a.mi) return null;
    time = a; end = b;
  } else {
    const hits = new Set<string>();
    for (const m of t2.matchAll(/\b(?:a las|a la|sobre las|hacia las|las) (\d{1,2})(?:[:.](\d{2}))?\b|\b(\d{1,2})[:.](\d{2})\b|\b(\d{1,2}) ?h\b/g)) {
      const h = +(m[1] ?? m[3] ?? m[5]), mi = +(m[2] ?? m[4] ?? 0);
      const x = toTime(h, mi);
      if (x === "bad") return null;
      hits.add(`${x.h}:${x.mi}`);
      time = x;
    }
    if (hits.size > 1) return null;
  }
  const ord = t2.match(/\b(?:la )?(primera|segunda|tercera|1a|2a|3a)( opcion| franja| hora)?\b/);
  const ordinal = ord && (ord[2] || !/primera hora/.test(t2)) ? ORDINAL[ord[1]] : null;
  if (!days.length && !time && !period && ordinal == null) return null;
  return { day: days[0] ?? null, time, end, period, ordinal };
}

/** De las franjas que propuso el proveedor, la única que encaja con lo que dice el mensaje. */
export function matchSlot(w: When, slots: Slot[], now: Date): Slot | null {
  const future = slots.filter((s) => Date.parse(s.end) > now.getTime());
  if (w.ordinal != null && !w.day && !w.time) return future[w.ordinal] ?? null;
  const hits = future.filter((s) => {
    const a = parts(new Date(s.start)), b = parts(new Date(s.end));
    if (w.day && !sameDay(w.day, a)) return false;
    if (w.time) {
      const t = w.time.h * 60 + w.time.mi, start = a.h * 60 + a.mi, endMin = (sameDay(a, b) ? b.h * 60 + b.mi : 24 * 60);
      if (t < start || t >= endMin) return false;
    }
    if (w.period && !w.time && (w.period === "manana") !== a.h < 14) return false;
    return true;
  });
  return hits.length === 1 && (w.day || w.time || w.period) ? hits[0] : null;
}

/**
 * Una cita concreta escrita a mano («el jueves a las 10»). Hace falta día y hora; tiene que ser futura (al
 * menos dentro de una hora), en los próximos 60 días y entre las 7:00 y las 21:00. Dura lo escrito o 2 horas.
 */
export function buildSlot(w: When, now: Date): Slot | null {
  if (!w.day || !w.time) return null;
  const start = madrid(w.day.y, w.day.m, w.day.d, w.time.h, w.time.mi);
  const endAt = w.end ? madrid(w.day.y, w.day.m, w.day.d, w.end.h, w.end.mi) : new Date(start.getTime() + 2 * 3_600_000);
  if (start.getTime() < now.getTime() + 3_600_000) return null;
  if (start.getTime() > now.getTime() + 60 * 86_400_000) return null;
  if (w.time.h < 7 || w.time.h * 60 + w.time.mi > 21 * 60) return null;
  if (endAt.getTime() - start.getTime() > 12 * 3_600_000) return null;
  return { start: start.toISOString(), end: endAt.toISOString() };
}

/** «jueves 21 de diciembre a las 10:00»: así se confirma siempre, para que un error se vea enseguida. */
export function longDate(iso: string) {
  const p = parts(new Date(iso));
  return `${WEEKDAYS[p.wd]} ${p.d} de ${MONTHS[p.m - 1]} a las ${String(p.h).padStart(2, "0")}:${String(p.mi).padStart(2, "0")}`;
}

/* ------------------------------ El paso ------------------------------ */

const eur = (n: number) => `${n.toLocaleString("es-ES")} €`;
const said = (who: string, what: string): [string, string] => [`${who} ha escrito: «${what.slice(0, 80)}${what.length > 80 ? "…" : ""}».`, `${who} wrote: “${what.slice(0, 80)}${what.length > 80 ? "…" : ""}”.`];

/** Cita a partir del texto: primero una de las franjas del proveedor; si no hay franjas, una fecha concreta. */
function citaStep(body: string, o: OrderCtx, now: Date, who: string, from: "cliente" | "proveedor"): OrderStep | null {
  if (!["aceptada", "aprobada", "programada"].includes(o.status)) return null;
  if (o.needs_quote && o.status === "aceptada") return null; // primero, presupuesto aprobado
  const w = parseWhen(body, now);
  if (!w) return null;
  if (o.slots.length) {
    const s = matchSlot(w, o.slots, now);
    if (s) return { move: "programar", rule: "proponer_cita", slot: s, reason: [`${who} elige la franja del ${longDate(s.start)}.`, `${who} picks the slot on ${longDate(s.start)}.`] };
    if (from === "cliente") return null; // no encaja con ninguna franja: mejor que lo vea una persona
  }
  const s = buildSlot(w, now);
  if (!s) return null;
  if (o.status === "programada" && o.scheduled_start === s.start) return null;
  const step: OrderStep = { move: "programar", rule: "proponer_cita", slot: s, reason: [`${who} propone el ${longDate(s.start)}.`, `${who} proposes ${longDate(s.start)}.`] };
  // Sin franjas del proveedor, la fecha del inquilino no se fija sola: el proveedor aún no la ha confirmado.
  if (from === "cliente") step.confirm = ["La fecha la propone el inquilino y el proveedor aún no la ha confirmado.", "The tenant proposed the date and the supplier hasn't confirmed it."];
  return step;
}

/**
 * El paso de la orden que pide el mensaje, solo con patrones. `null` si no hay paso claro.
 * `role` es el papel de quien escribe en el caso.
 */
export function orderStep(body: string, role: string, o: OrderCtx | null, now: Date, who: string): OrderStep | null {
  if (!o) return null;
  const t = norm(body);
  if (!t) return null;

  if (role === "inquilino" || role === "residente") {
    if (NO_RESUELTO.test(t) && o.status === "hecha") return { move: "no_resuelto", rule: "reabrir", reason: said(who, body) };
    if (YA_FUNCIONA.test(t) && !NO_RESUELTO.test(t)) {
      if (o.status === "hecha") return { move: "verificar", rule: "verificar", reason: said(who, body) };
      if (o.status === "programada") return { move: "cerrar", rule: "verificar", reason: said(who, body) };
    }
    return citaStep(body, o, now, who, "cliente");
  }

  if (role === "proveedor") {
    const amount = parseAmount(body);
    if (RECHAZA.test(t) && ["enviada", "aceptada"].includes(o.status)) return { move: "rechazar", rule: "registrar_proveedor", reason: said(who, body) };
    if (amount != null && ["enviada", "aceptada", "presupuestada"].includes(o.status) && (o.needs_quote || o.status !== "enviada")) {
      if (o.status === "presupuestada" && o.quote_amount === amount) return null;
      return { move: "presupuestar", rule: "registrar_proveedor", amount, reason: [`${who} pasa presupuesto: ${eur(amount)}.`, `${who} sends a quote: ${eur(amount)}.`] };
    }
    if (HECHO.test(t) && o.status === "programada") return { move: "hecha", rule: "registrar_proveedor", reason: said(who, body) };
    const cita = citaStep(body, o, now, who, "proveedor");
    if (cita) return cita;
    if (ACEPTA.test(t) && o.status === "enviada") return { move: "aceptar", rule: "registrar_proveedor", reason: said(who, body) };
    return null;
  }

  if (role === "propietario" && o.status === "presupuestada" && o.ownerPending && o.quote_amount != null) {
    if (NO_PROP.test(t)) return { move: "rechazo_propietario", rule: "registrar_propietario", reason: said(who, body) };
    if ((SI_PROP.test(t) && t.length <= 80) || SI_PROP_ANY.test(t)) return { move: "aprobar_propietario", rule: "registrar_propietario", amount: o.quote_amount, reason: [`${who} aprueba el presupuesto de ${eur(o.quote_amount)}: «${body.slice(0, 60)}».`, `${who} approves the ${eur(o.quote_amount)} quote.`] };
  }
  return null;
}

/* ------------------------------ Pista de Claude, comprobada ------------------------------ */

export const HINTS = ["verificar", "no_resuelto", "aceptar", "rechazar", "presupuesto", "hecho", "cita", "si_propietario", "no_propietario"] as const;
export type Hint = { paso: (typeof HINTS)[number] | null; importe: number | null; cita: string | null };

/**
 * Convierte la pista de Claude en un paso solo si el propio texto la respalda: el importe tiene que estar
 * escrito igual; la fecha, coincidir con lo que dice el mensaje. Siempre queda para que lo confirme una persona.
 */
export function fromHint(h: Hint, body: string, role: string, o: OrderCtx | null, now: Date, who: string): OrderStep | null {
  if (!o || !h.paso) return null;
  const confirm: [string, string] = ["Lo ha interpretado la IA a partir de un texto libre: confírmalo.", "The AI read this from free text: please confirm."];
  const why = said(who, body);
  const ok = (s: OrderStep | null) => (s ? { ...s, confirm } : null);
  const cli = role === "inquilino" || role === "residente", prov = role === "proveedor", prop = role === "propietario";
  switch (h.paso) {
    case "verificar": return cli && (o.status === "hecha" || o.status === "programada") ? ok({ move: o.status === "hecha" ? "verificar" : "cerrar", rule: "verificar", reason: why }) : null;
    case "no_resuelto": return cli && o.status === "hecha" ? ok({ move: "no_resuelto", rule: "reabrir", reason: why }) : null;
    case "aceptar": return prov && o.status === "enviada" ? ok({ move: "aceptar", rule: "registrar_proveedor", reason: why }) : null;
    case "rechazar": return prov && ["enviada", "aceptada"].includes(o.status) ? ok({ move: "rechazar", rule: "registrar_proveedor", reason: why }) : null;
    case "hecho": return prov && o.status === "programada" ? ok({ move: "hecha", rule: "registrar_proveedor", reason: why }) : null;
    case "presupuesto": {
      const a = parseAmount(body);
      if (!prov || a == null || h.importe == null || Math.abs(a - h.importe) > 0.001 || !["enviada", "aceptada", "presupuestada"].includes(o.status)) return null;
      return ok({ move: "presupuestar", rule: "registrar_proveedor", amount: a, reason: [`${who} pasa presupuesto: ${eur(a)}.`, `${who} sends a quote: ${eur(a)}.`] });
    }
    case "si_propietario": return prop && o.status === "presupuestada" && o.ownerPending && o.quote_amount != null ? ok({ move: "aprobar_propietario", rule: "registrar_propietario", amount: o.quote_amount, reason: why }) : null;
    case "no_propietario": return prop && o.status === "presupuestada" && o.ownerPending ? ok({ move: "rechazo_propietario", rule: "registrar_propietario", reason: why }) : null;
    case "cita": {
      if (!(cli || prov) || !h.cita || !["aceptada", "aprobada", "programada"].includes(o.status) || (o.needs_quote && o.status === "aceptada")) return null;
      const m = h.cita.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})$/);
      if (!m) return null;
      const w = parseWhen(body, now);
      // El día de la pista tiene que ser el que dice el texto; si el texto da hora, también la hora.
      if (!w?.day || w.day.y !== +m[1] || w.day.m !== +m[2] || w.day.d !== +m[3]) return null;
      if (w.time && (w.time.h !== +m[4] || w.time.mi !== +m[5])) return null;
      const s = buildSlot({ ...w, time: { h: +m[4], mi: +m[5] } }, now);
      if (!s) return null;
      if (o.slots.length && cli && !o.slots.some((x) => x.start === s.start)) return null;
      return ok({ move: "programar", rule: "proponer_cita", slot: s, reason: [`${who} propone el ${longDate(s.start)}.`, `${who} proposes ${longDate(s.start)}.`] });
    }
  }
}

/* ------------------------------ Respuestas con plantilla tras aplicar el paso ------------------------------ */

const firstName = (s: string) => s.trim().split(/\s+/)[0];

/** Lo que se le dice a quien escribió, una vez hecho el paso. Sin IA. `null`: no hace falta decir nada. */
export function replyFor(move: OrderMove, name: string, o: { supplier: string | null; amount: number | null; slot: Slot | null }): string | null {
  const n = firstName(name);
  const sup = o.supplier ?? "el técnico";
  switch (move) {
    case "verificar": case "cerrar": return `¡Qué bien, ${n}! Gracias por confirmarlo. Damos el trabajo por terminado; si vuelve a pasar, escríbenos por aquí.`;
    case "no_resuelto": return `Vaya, ${n}, lo sentimos. Avisamos a ${sup} para que vuelva a pasar y te escribimos con la nueva cita.`;
    case "aceptar": return `Gracias, ${n}. Queda aceptado. Cuando puedas, dinos qué día y a qué hora te va bien pasar.`;
    case "presupuestar": return `Gracias, ${n}. Recibido el presupuesto de ${o.amount != null ? eur(o.amount) : "tu parte"}. Te avisamos en cuanto esté aprobado.`;
    case "hecha": return `Gracias, ${n}. Lo anotamos como hecho y lo confirmamos con el inquilino.`;
    case "rechazar": return `Entendido, ${n}. Gracias por avisar; buscamos a otra persona para este trabajo.`;
    case "programar": return o.slot ? `Perfecto, ${n}. Queda fijada la visita el ${longDate(o.slot.start)}. Si no es así, dínoslo y lo cambiamos.` : null;
    case "aprobar_propietario": return `Gracias, ${n}. Damos el visto bueno a ${sup} para hacer el trabajo${o.amount != null ? ` por ${eur(o.amount)}` : ""}.`;
    case "rechazo_propietario": return `Entendido, ${n}. No seguimos con este presupuesto. Te contamos las alternativas en cuanto las tengamos.`;
    default: return null;
  }
}

/** Qué actor y qué acción de la orden aplica cada paso compuesto (en orden). */
export function plan(move: OrderMove): { action: WOAction; by: Actor }[] {
  switch (move) {
    case "cerrar": return [{ action: "hecha", by: "gestor" }, { action: "verificar", by: "gestor" }];
    case "aprobar_propietario": return [{ action: "aprobar", by: "gestor" }];
    case "rechazo_propietario": case "pedir_propietario": return [];
    default: return [{ action: move, by: "gestor" }];
  }
}

/** El paso que el Gestor IA dejó en una orden (columna ai_pending). Sin `apply_after`: propuesta. */
export type Pending = {
  id: string; move: OrderMove; rule: OrderRule; amount: number | null; slot: Slot | null;
  reasons: [string, string][]; lane: string | null; who: string | null; message: string | null;
  at: string; apply_after: string | null; from_status: WOStatus;
};
export const isPending = (x: unknown): x is Pending => !!x && typeof x === "object" && typeof (x as Pending).id === "string" && typeof (x as Pending).move === "string";

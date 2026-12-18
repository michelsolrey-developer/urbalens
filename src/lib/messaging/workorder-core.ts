/**
 * Orden de trabajo de un proveedor: estados, quién puede hacer cada paso y con qué condiciones.
 * Pura (sin red ni base de datos): el servidor solo aplica lo que devuelve `transition`. Pruebas en messaging.test.ts.
 */

export const WO_STATUSES = ["borrador", "enviada", "aceptada", "rechazada", "presupuestada", "aprobada", "programada", "hecha", "verificada", "cancelada"] as const;
export type WOStatus = (typeof WO_STATUSES)[number];
export type Actor = "gestor" | "proveedor" | "cliente" | "sistema";
export type WOAction = "enviar" | "aceptar" | "rechazar" | "presupuestar" | "aprobar" | "proponer_franjas" | "programar" | "hecha" | "verificar" | "no_resuelto" | "cancelar";

export type Slot = { start: string; end: string };
export type HistoryEntry = { from: WOStatus; to: WOStatus; action: WOAction; by: Actor; at: string; note?: string | null };
export type WorkOrder = {
  status: WOStatus; needs_quote: boolean; quote_amount: number | null; approved_override: string | null;
  slots: Slot[]; scheduled_start: string | null; scheduled_end: string | null; history: HistoryEntry[];
};
export type Ctx = { threshold: number; ownerApproved: boolean; now?: Date };
export type Input = {
  amount?: number | null; note?: string | null; slots?: Slot[]; slot?: Slot; override?: string | null;
  photos?: { path: string; name: string }[]; rating?: number | null;
};

export const FINAL: WOStatus[] = ["rechazada", "verificada", "cancelada"];
export const WO_LABEL: Record<WOStatus, string> = {
  borrador: "Borrador", enviada: "Enviada al proveedor", aceptada: "Aceptada", rechazada: "Rechazada por el proveedor",
  presupuestada: "Presupuesto recibido", aprobada: "Presupuesto aprobado", programada: "Cita programada", hecha: "Trabajo hecho",
  verificada: "Resuelta y comprobada", cancelada: "Cancelada",
};
export const ACTION_LABEL: Record<WOAction, string> = {
  enviar: "Enviar al proveedor", aceptar: "Aceptar el trabajo", rechazar: "Rechazar el trabajo", presupuestar: "Enviar presupuesto",
  aprobar: "Aprobar el presupuesto", proponer_franjas: "Proponer franjas", programar: "Fijar la cita", hecha: "Marcar como hecho",
  verificar: "Confirmar que está resuelto", no_resuelto: "No está resuelto", cancelar: "Cancelar la orden",
};

const OPEN = WO_STATUSES.filter((s) => !FINAL.includes(s));
const RULES: Record<WOAction, { from: readonly WOStatus[]; by: readonly Actor[] }> = {
  enviar: { from: ["borrador"], by: ["gestor"] },
  aceptar: { from: ["enviada"], by: ["proveedor", "gestor"] },
  rechazar: { from: ["enviada", "aceptada"], by: ["proveedor", "gestor"] },
  presupuestar: { from: ["aceptada", "presupuestada"], by: ["proveedor", "gestor"] },
  aprobar: { from: ["presupuestada"], by: ["gestor"] },
  proponer_franjas: { from: ["aceptada", "presupuestada", "aprobada", "programada"], by: ["proveedor", "gestor"] },
  programar: { from: ["aceptada", "aprobada", "programada"], by: ["gestor", "cliente", "proveedor"] },
  hecha: { from: ["programada"], by: ["proveedor", "gestor"] },
  verificar: { from: ["hecha"], by: ["cliente", "gestor"] },
  no_resuelto: { from: ["hecha"], by: ["cliente", "gestor"] },
  cancelar: { from: OPEN, by: ["gestor"] },
};

/** ¿Puede este actor hacer esta acción ahora? (para mostrar u ocultar botones; `transition` es quien manda). */
export const can = (o: Pick<WorkOrder, "status">, action: WOAction, by: Actor) => RULES[action].from.includes(o.status) && RULES[action].by.includes(by);
export const actionsFor = (o: Pick<WorkOrder, "status">, by: Actor) => (Object.keys(RULES) as WOAction[]).filter((a) => can(o, a, by));

/** ¿Hace falta el visto bueno del propietario para este presupuesto? */
export const needsOwner = (amount: number | null, threshold: number) => amount != null && amount > threshold;

const MAX_SLOTS = 3;
const validSlot = (s: Slot | undefined, now: Date) => {
  if (!s) return false;
  const a = Date.parse(s.start), b = Date.parse(s.end);
  return Number.isFinite(a) && Number.isFinite(b) && b > a && b - a <= 12 * 3_600_000 && b > now.getTime();
};

export class TransitionError extends Error {}

/**
 * Aplica una acción. Devuelve los campos que cambian (incluido el historial) o lanza TransitionError con un texto
 * para la persona. Nunca muta la orden recibida.
 */
export function transition(o: WorkOrder, action: WOAction, by: Actor, input: Input, ctx: Ctx): Partial<WorkOrder> & { status: WOStatus; extra: Record<string, unknown> } {
  const now = ctx.now ?? new Date();
  const rule = RULES[action];
  if (!rule.by.includes(by)) throw new TransitionError("No puedes hacer este paso.");
  if (!rule.from.includes(o.status)) throw new TransitionError(`No se puede «${ACTION_LABEL[action].toLowerCase()}» cuando la orden está en «${WO_LABEL[o.status].toLowerCase()}».`);
  let to: WOStatus = o.status;
  const patch: Partial<WorkOrder> = {};
  const extra: Record<string, unknown> = {};
  const note = input.note?.trim().slice(0, 1000) || null;

  switch (action) {
    case "enviar": to = "enviada"; break;
    case "aceptar": to = "aceptada"; break;
    case "rechazar": to = "rechazada"; break;
    case "presupuestar": {
      const amount = input.amount;
      if (amount == null || !Number.isFinite(amount) || amount < 0 || amount > 1_000_000) throw new TransitionError("Indica el importe del presupuesto.");
      to = "presupuestada";
      patch.quote_amount = Math.round(amount * 100) / 100;
      extra.quote_note = note; extra.quote_at = now.toISOString();
      break;
    }
    case "aprobar": {
      if (o.quote_amount == null) throw new TransitionError("Aún no hay presupuesto que aprobar.");
      const override = input.override?.trim() || null;
      if (needsOwner(o.quote_amount, ctx.threshold) && !ctx.ownerApproved) {
        if (!override || override.length < 10) throw new TransitionError(`El presupuesto supera tu umbral (${ctx.threshold.toLocaleString("es-ES")} €): necesita el visto bueno del propietario o un motivo de urgencia.`);
        patch.approved_override = override.slice(0, 300);
      }
      to = "aprobada";
      break;
    }
    case "proponer_franjas": {
      const slots = (input.slots ?? []).filter((s) => validSlot(s, now)).slice(0, MAX_SLOTS);
      if (!slots.length) throw new TransitionError("Propón al menos una franja futura (de hasta 12 horas).");
      patch.slots = slots.sort((a, b) => a.start.localeCompare(b.start));
      break; // el estado no cambia
    }
    case "programar": {
      if (o.needs_quote && o.status === "aceptada") throw new TransitionError("Primero hay que recibir y aprobar el presupuesto.");
      if (!validSlot(input.slot, now)) throw new TransitionError("Elige una franja futura.");
      if (by === "cliente" && !o.slots.some((s) => s.start === input.slot!.start && s.end === input.slot!.end)) throw new TransitionError("Esa franja ya no está disponible.");
      to = "programada";
      patch.scheduled_start = input.slot!.start; patch.scheduled_end = input.slot!.end;
      break;
    }
    case "hecha": to = "hecha"; extra.done_at = now.toISOString(); extra.done_note = note; if (input.photos?.length) extra.photos = input.photos.slice(0, 8); if (input.amount != null && input.amount >= 0) extra.final_amount = Math.round(input.amount * 100) / 100; break;
    case "verificar": to = "verificada"; extra.verified_at = now.toISOString(); extra.verified_via = by === "cliente" ? "cliente" : "gestor"; if (input.rating != null && input.rating >= 1 && input.rating <= 5) extra.rating = Math.round(input.rating); break;
    case "no_resuelto": to = o.needs_quote ? "aprobada" : "aceptada"; patch.scheduled_start = null; patch.scheduled_end = null; patch.slots = []; break;
    case "cancelar": to = "cancelada"; break;
  }
  patch.history = [...o.history, { from: o.status, to, action, by, at: now.toISOString(), note }].slice(-50);
  return { ...patch, status: to, extra };
}

/** Qué falta y quién tiene que hacerlo, para la bandeja y los portales. */
export function nextStep(o: Pick<WorkOrder, "status" | "needs_quote" | "slots">): { who: Actor | null; text: string } {
  switch (o.status) {
    case "borrador": return { who: "gestor", text: "Revisa y envía la orden al proveedor." };
    case "enviada": return { who: "proveedor", text: "Esperando a que el proveedor acepte." };
    case "aceptada": return o.needs_quote ? { who: "proveedor", text: "Esperando el presupuesto del proveedor." } : o.slots.length ? { who: "cliente", text: "Esperando a que el cliente elija franja." } : { who: "proveedor", text: "Esperando franjas del proveedor." };
    case "presupuestada": return { who: "gestor", text: "Revisa y aprueba el presupuesto." };
    case "aprobada": return o.slots.length ? { who: "cliente", text: "Esperando a que el cliente elija franja." } : { who: "proveedor", text: "Esperando franjas del proveedor." };
    case "programada": return { who: "proveedor", text: "Cita fijada. Falta que el proveedor haga el trabajo." };
    case "hecha": return { who: "cliente", text: "Esperando a que el cliente confirme que está resuelto." };
    default: return { who: null, text: WO_LABEL[o.status] + "." };
  }
}

import { describe, expect, it } from "vitest";
import { buildSlot, fromHint, longDate, madrid, matchSlot, orderStep, parseAmount, parseWhen, replyFor, type OrderCtx } from "./gestor-orders-core";

// Sábado 19 de diciembre de 2026, 10:00 en Madrid.
const now = new Date("2026-12-19T09:00:00Z");
const base: OrderCtx = { status: "aceptada", needs_quote: false, quote_amount: null, slots: [], scheduled_start: null, ownerPending: false, supplier: "Jordi Puig" };
const o = (x: Partial<OrderCtx>): OrderCtx => ({ ...base, ...x });
const slot = (start: string, h = 2) => ({ start, end: new Date(Date.parse(start) + h * 3_600_000).toISOString() });

describe("importes", () => {
  it("lee un importe en euros y solo si no hay dudas", () => {
    expect(parseAmount("Son 380 € con IVA")).toBe(380);
    expect(parseAmount("1.250 euros")).toBe(1250);
    expect(parseAmount("total 450,50 eur")).toBe(450.5);
    expect(parseAmount("380€ material y 120€ mano de obra")).toBeNull();
    expect(parseAmount("voy a las 10")).toBeNull();
  });
});

describe("fechas en texto libre", () => {
  it("día y hora en Madrid, con horario de invierno y de verano", () => {
    expect(madrid(2026, 12, 21, 10, 0).toISOString()).toBe("2026-12-21T09:00:00.000Z");
    expect(madrid(2027, 7, 1, 10, 0).toISOString()).toBe("2027-07-01T08:00:00.000Z");
  });
  it("entiende «el lunes a las 10», «mañana por la tarde» y «el 23/12 de 9 a 11»", () => {
    expect(parseWhen("Puedo ir el lunes a las 10", now)).toMatchObject({ day: { y: 2026, m: 12, d: 21 }, time: { h: 10, mi: 0 } });
    expect(parseWhen("mañana por la tarde", now)).toMatchObject({ day: { d: 20 }, period: "tarde", time: null });
    expect(parseWhen("el 23/12 de 9 a 11", now)).toMatchObject({ day: { d: 23 }, time: { h: 9 }, end: { h: 11 } });
    expect(parseWhen("a las 5 de la tarde del martes", now)).toMatchObject({ day: { d: 22 }, time: { h: 17 } });
  });
  it("«por la mañana» no es el día de mañana", () => {
    expect(parseWhen("el lunes por la mañana", now)).toMatchObject({ day: { d: 21 }, period: "manana" });
  });
  it("ante la duda, nada: dos días, dos horas, una negación, «a las 7» o un día que no cuadra", () => {
    expect(parseWhen("el lunes o el martes", now)).toBeNull();
    expect(parseWhen("a las 10 o a las 12", now)).toBeNull();
    expect(parseWhen("el lunes no puedo", now)).toBeNull();
    expect(parseWhen("el lunes a las 7", now)).toBeNull();
    expect(parseWhen("el jueves 21", now)).toBeNull(); // el 21 es lunes
    expect(parseWhen("gracias por todo", now)).toBeNull();
  });
  it("una cita fija necesita día y hora, futura, en horario y en los próximos 60 días", () => {
    expect(buildSlot(parseWhen("el lunes a las 10", now)!, now)).toEqual({ start: "2026-12-21T09:00:00.000Z", end: "2026-12-21T11:00:00.000Z" });
    expect(buildSlot(parseWhen("el lunes", now)!, now)).toBeNull();
    expect(buildSlot(parseWhen("hoy a las 10:30", now)!, now)).toBeNull(); // en menos de una hora
    expect(buildSlot(parseWhen("el lunes a las 22:00", now)!, now)).toBeNull();
    expect(buildSlot(parseWhen("el 15 de marzo a las 10", now)!, now)).toBeNull();
    expect(longDate("2026-12-21T09:00:00.000Z")).toBe("lunes 21 de diciembre a las 10:00");
  });
  it("de las franjas del proveedor, elige la única que encaja", () => {
    const slots = [slot("2026-12-21T08:00:00Z"), slot("2026-12-22T15:00:00Z")];
    expect(matchSlot(parseWhen("me va mejor el martes", now)!, slots, now)).toEqual(slots[1]);
    expect(matchSlot(parseWhen("la primera", now)!, slots, now)).toEqual(slots[0]);
    expect(matchSlot(parseWhen("por la tarde", now)!, slots, now)).toEqual(slots[1]);
    expect(matchSlot(parseWhen("el miércoles", now)!, slots, now)).toBeNull();
  });
});

describe("paso de la orden según quién escribe", () => {
  it("inquilino: «ya funciona» cierra; «sigue igual» reabre; cita entre las franjas", () => {
    expect(orderStep("Ya funciona todo, gracias", "inquilino", o({ status: "hecha" }), now, "Elena")).toMatchObject({ move: "verificar", rule: "verificar" });
    expect(orderStep("Ya funciona", "inquilino", o({ status: "programada" }), now, "Elena")).toMatchObject({ move: "cerrar" });
    expect(orderStep("Sigue goteando igual", "inquilino", o({ status: "hecha" }), now, "Elena")).toMatchObject({ move: "no_resuelto", rule: "reabrir" });
    const slots = [slot("2026-12-21T08:00:00Z"), slot("2026-12-22T15:00:00Z")];
    expect(orderStep("Me va bien el martes", "inquilino", o({ status: "aprobada", slots }), now, "Elena")).toMatchObject({ move: "programar", slot: slots[1] });
    expect(orderStep("Me va bien el miércoles", "inquilino", o({ status: "aprobada", slots }), now, "Elena")).toBeNull();
  });
  it("inquilino sin franjas: la fecha queda para confirmar", () => {
    expect(orderStep("¿Puede venir el lunes a las 10?", "inquilino", o({ status: "aprobada" }), now, "Elena")).toMatchObject({ move: "programar", confirm: expect.any(Array) });
  });
  it("proveedor: acepta, presupuesto, hecho, rechazo y cita", () => {
    expect(orderStep("Acepto, me encargo yo", "proveedor", o({ status: "enviada" }), now, "Jordi")).toMatchObject({ move: "aceptar", rule: "registrar_proveedor" });
    expect(orderStep("Son 380 € con IVA", "proveedor", o({ status: "aceptada", needs_quote: true }), now, "Jordi")).toMatchObject({ move: "presupuestar", amount: 380 });
    expect(orderStep("Terminado, ya está cambiado el latiguillo", "proveedor", o({ status: "programada" }), now, "Jordi")).toMatchObject({ move: "hecha" });
    expect(orderStep("No puedo cogerlo, lo siento", "proveedor", o({ status: "enviada" }), now, "Jordi")).toMatchObject({ move: "rechazar" });
    const c = orderStep("Paso el lunes a las 10", "proveedor", o({ status: "aceptada" }), now, "Jordi");
    expect(c).toMatchObject({ move: "programar", slot: { start: "2026-12-21T09:00:00.000Z" } });
    expect(c?.confirm).toBeUndefined();
    // Con presupuesto pendiente, aún no hay cita.
    expect(orderStep("Paso el lunes a las 10", "proveedor", o({ status: "aceptada", needs_quote: true }), now, "Jordi")).toBeNull();
  });
  it("propietario: sí o no, solo si el presupuesto le espera", () => {
    const pend = o({ status: "presupuestada", quote_amount: 380, ownerPending: true });
    expect(orderStep("Sí, adelante", "propietario", pend, now, "Marc")).toMatchObject({ move: "aprobar_propietario", amount: 380 });
    expect(orderStep("Me parece muy caro", "propietario", pend, now, "Marc")).toMatchObject({ move: "rechazo_propietario" });
    expect(orderStep("Sí, adelante", "propietario", o({ status: "presupuestada", quote_amount: 380 }), now, "Marc")).toBeNull();
  });
  it("lo que no encaja con el estado de la orden no mueve nada", () => {
    expect(orderStep("Ya funciona", "inquilino", o({ status: "enviada" }), now, "Elena")).toBeNull();
    expect(orderStep("Terminado", "proveedor", o({ status: "aceptada" }), now, "Jordi")).toBeNull();
    expect(orderStep("Ya funciona", "inquilino", null, now, "Elena")).toBeNull();
  });
});

describe("pista de Claude, comprobada contra el texto", () => {
  it("el importe tiene que estar escrito igual y la fecha coincidir", () => {
    const ord = o({ status: "aceptada", needs_quote: true });
    expect(fromHint({ paso: "presupuesto", importe: 380, cita: null }, "Te lo dejo en 380 euros todo", "proveedor", ord, now, "Jordi")).toMatchObject({ move: "presupuestar", amount: 380, confirm: expect.any(Array) });
    expect(fromHint({ paso: "presupuesto", importe: 400, cita: null }, "Te lo dejo en 380 euros todo", "proveedor", ord, now, "Jordi")).toBeNull();
    expect(fromHint({ paso: "presupuesto", importe: 380, cita: null }, "Te lo paso luego", "proveedor", ord, now, "Jordi")).toBeNull();
    const ap = o({ status: "aprobada" });
    expect(fromHint({ paso: "cita", importe: null, cita: "2026-12-21 10:00" }, "Si os parece me paso el lunes sobre las 10 y lo miro", "proveedor", ap, now, "Jordi")).toMatchObject({ move: "programar" });
    expect(fromHint({ paso: "cita", importe: null, cita: "2026-12-22 10:00" }, "me paso el lunes a las 10", "proveedor", ap, now, "Jordi")).toBeNull();
  });
});

describe("respuestas con plantilla", () => {
  it("la cita se confirma con la fecha completa", () => {
    expect(replyFor("programar", "Elena Torres", { supplier: "Jordi", amount: null, slot: slot("2026-12-21T09:00:00Z") })).toContain("lunes 21 de diciembre a las 10:00");
    expect(replyFor("presupuestar", "Jordi Puig", { supplier: null, amount: 380, slot: null })).toContain("380 €");
  });
});

import { describe, expect, it } from "vitest";
import { actionsFor, nextStep, transition, TransitionError, type WorkOrder } from "./workorder-core";
import { guessTrade, hashToken, inWaWindow, looksUrgent, newRef, newToken, normalizePhone, refInSubject, refTag, shouldNotify, suggestSuppliers, supplierRow, validTokenShape, visibleTo } from "./messaging-core";

const now = new Date("2026-12-18T10:00:00Z");
const wo = (o: Partial<WorkOrder> = {}): WorkOrder => ({ status: "borrador", needs_quote: true, quote_amount: null, approved_override: null, slots: [], scheduled_start: null, scheduled_end: null, history: [], ...o });
const ctx = { threshold: 300, ownerApproved: false, now };
const slot = { start: "2026-12-19T08:00:00Z", end: "2026-12-19T10:00:00Z" };

describe("orden de trabajo", () => {
  it("recorre el camino completo con presupuesto", () => {
    let o = wo();
    const step = (a: Parameters<typeof transition>[1], by: Parameters<typeof transition>[2], i = {}, c = ctx) => { const r = transition(o, a, by, i, c); o = { ...o, ...r }; return r; };
    step("enviar", "gestor");
    step("aceptar", "proveedor");
    step("presupuestar", "proveedor", { amount: 180 });
    step("aprobar", "gestor");
    step("proponer_franjas", "proveedor", { slots: [slot, { start: "2026-12-17T08:00:00Z", end: "2026-12-17T09:00:00Z" }] });
    expect(o.slots).toEqual([slot]); // la franja pasada se descarta
    step("programar", "cliente", { slot });
    expect(o.scheduled_start).toBe(slot.start);
    step("hecha", "proveedor", { note: "Cambiado el sifón" });
    const r = step("verificar", "cliente", { rating: 5 });
    expect(o.status).toBe("verificada");
    expect(r.extra.verified_via).toBe("cliente");
    expect(o.history.map((h) => h.to)).toEqual(["enviada", "aceptada", "presupuestada", "aprobada", "aprobada", "programada", "hecha", "verificada"]);
  });

  it("no deja aprobar por encima del umbral sin el propietario, salvo urgencia con motivo", () => {
    const o = wo({ status: "presupuestada", quote_amount: 640 });
    expect(() => transition(o, "aprobar", "gestor", {}, ctx)).toThrow(TransitionError);
    expect(transition(o, "aprobar", "gestor", {}, { ...ctx, ownerApproved: true }).status).toBe("aprobada");
    expect(transition(o, "aprobar", "gestor", { override: "Fuga activa: inunda al vecino de abajo" }, ctx).approved_override).toMatch(/Fuga/);
  });

  it("controla quién hace cada paso y desde qué estado", () => {
    expect(() => transition(wo({ status: "enviada" }), "aceptar", "cliente", {}, ctx)).toThrow(/No puedes/);
    expect(() => transition(wo({ status: "borrador" }), "hecha", "proveedor", {}, ctx)).toThrow(/No se puede/);
    expect(() => transition(wo({ status: "aceptada" }), "programar", "gestor", { slot }, ctx)).toThrow(/presupuesto/);
    expect(transition(wo({ status: "aceptada", needs_quote: false }), "programar", "gestor", { slot }, ctx).status).toBe("programada");
    expect(() => transition(wo({ status: "aprobada", slots: [slot] }), "programar", "cliente", { slot: { ...slot, start: "2026-12-19T09:00:00Z" } }, ctx)).toThrow(/disponible/);
    expect(actionsFor(wo({ status: "hecha" }), "cliente").sort()).toEqual(["no_resuelto", "verificar"]);
    expect(actionsFor(wo({ status: "verificada" }), "gestor")).toEqual([]);
  });

  it("si no está resuelto vuelve a pedir cita", () => {
    const r = transition(wo({ status: "hecha", slots: [slot], scheduled_start: slot.start, scheduled_end: slot.end }), "no_resuelto", "cliente", {}, ctx);
    expect(r.status).toBe("aprobada");
    expect(r.scheduled_start).toBeNull();
    expect(nextStep({ status: "aprobada", needs_quote: true, slots: [] }).who).toBe("proveedor");
  });
});

describe("mensajería", () => {
  it("cada participante solo ve su carril y lo ya enviado", () => {
    const m = (o: object) => ({ direction: "saliente" as const, lane_participant_id: "p1", status: "enviado" as const, ...o });
    expect(visibleTo(m({}), { kind: "participante", id: "p1" })).toBe(true);
    expect(visibleTo(m({}), { kind: "participante", id: "p2" })).toBe(false);
    expect(visibleTo(m({ status: "aprobacion" }), { kind: "participante", id: "p1" })).toBe(false);
    expect(visibleTo(m({ direction: "interno", lane_participant_id: null }), { kind: "participante", id: "p1" })).toBe(false);
    expect(visibleTo(m({ direction: "interno", lane_participant_id: null }), { kind: "equipo" })).toBe(true);
    // Las notas del Gestor IA van en la pestaña de la persona, pero esa persona nunca las ve.
    expect(visibleTo(m({ direction: "interno" }), { kind: "participante", id: "p1" })).toBe(false);
    // Lo que el Gestor IA envía solo no llega hasta que pasa el rato de «Deshacer».
    expect(visibleTo(m({ status: "programado" }), { kind: "participante", id: "p1" })).toBe(false);
  });

  it("tokens, referencias y teléfonos", () => {
    const t = newToken();
    expect(validTokenShape(t)).toBe(true);
    expect(hashToken(t)).toHaveLength(64);
    expect(hashToken(t)).not.toContain(t);
    const ref = newRef();
    expect(refInSubject(`Re: Fuga en la cocina ${refTag(ref)}`)).toBe(ref);
    expect(refInSubject("Re: hola")).toBeNull();
    expect(normalizePhone("612 34 56 78")).toBe("+34612345678");
    expect(normalizePhone("0034 612345678")).toBe("+34612345678");
    expect(normalizePhone("+49 151 2345678")).toBe("+491512345678");
    expect(normalizePhone("hola")).toBeNull();
  });

  it("ventana de WhatsApp y avisos", () => {
    expect(inWaWindow({ wa_window_until: "2026-12-18T11:00:00Z" }, now)).toBe(true);
    expect(inWaWindow({ wa_window_until: null }, now)).toBe(false);
    expect(shouldNotify({ last_notified_at: "2026-12-18T09:55:00Z" }, now)).toBe(false);
    expect(shouldNotify({ last_notified_at: "2026-12-18T09:45:00Z" }, now)).toBe(true);
  });

  it("adivina el oficio y la urgencia, y sugiere proveedor", () => {
    expect(guessTrade("Hay una fuga debajo del fregadero")).toBe("fontaneria");
    expect(guessTrade("La caldera no enciende")).toBe("climatizacion");
    expect(guessTrade("Algo raro")).toBe("otros");
    expect(looksUrgent("Huele a gas en la cocina")).toBe(true);
    expect(looksUrgent("La persiana va dura")).toBe(false);
    const list = [
      { id: "a", name: "Fontanería Puig", trades: ["fontaneria"], zones: ["Gràcia"], active: true, rating: 4.2, jobs_done: 12 },
      { id: "b", name: "Aguas Ya", trades: ["fontaneria"], zones: ["Sants"], active: true, rating: 4.9, jobs_done: 40 },
      { id: "c", name: "Inactivo", trades: ["fontaneria"], zones: ["Gràcia"], active: false, rating: 5, jobs_done: 99 },
      { id: "d", name: "Luz SL", trades: ["electricidad"], zones: [], active: true, rating: 5, jobs_done: 5 },
    ];
    const s = suggestSuppliers(list, { trade: "fontaneria", zone: "Gracia, Barcelona" });
    expect(s.map((x) => x.id)).toEqual(["a", "b"]);
    expect(s[0].zoneHit).toBe(true);
  });
});

describe("proveedores", () => {
  it("normaliza el alta y explica lo que falta", () => {
    const r = supplierRow({ name: "  Fontanería Puig ", trades: ["fontaneria", "inventado", "fontaneria"], zones: [" Gràcia", "Gràcia", ""], phone: "612 34 56 78", email: "PUIG@Mail.com", channel: "whatsapp", fee: 35.456 });
    expect(r).toMatchObject({ name: "Fontanería Puig", trades: ["fontaneria"], zones: ["Gràcia"], phone: "+34612345678", email: "puig@mail.com", preferred_channel: "whatsapp", callout_fee: 35.46 });
    expect(() => supplierRow({ name: "X", trades: ["fontaneria"], zones: [] })).toThrow(/nombre/);
    expect(() => supplierRow({ name: "Puig", trades: ["nada"], zones: [] })).toThrow(/oficio/);
    expect(() => supplierRow({ name: "Puig", trades: ["fontaneria"], zones: [], channel: "whatsapp" })).toThrow(/móvil/);
    expect(() => supplierRow({ name: "Puig", trades: ["fontaneria"], zones: [], email: "no-es-correo", channel: "email" })).toThrow(/correo/);
    expect(supplierRow({ name: "Puig", trades: ["fontaneria"], zones: [] }).preferred_channel).toBe("enlace");
  });
});

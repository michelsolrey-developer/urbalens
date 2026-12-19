import { describe, expect, it } from "vitest";
import { caseState, type CaseSignals } from "./messaging-core";

const base: CaseSignals = { needsReply: false, pendingApproval: 0, failed: 0, order: null, last: null };

describe("bandeja: grupo y etiqueta de cada caso (sin IA)", () => {
  it("lo que necesita a una persona va primero", () => {
    expect(caseState({ ...base, needsReply: true, last: { direction: "entrante", who: "Elena Torres" } })).toMatchObject({ bucket: "te_necesita", label: "Responder a Elena" });
    expect(caseState({ ...base, failed: 1 })).toMatchObject({ bucket: "te_necesita", tone: "no" });
    expect(caseState({ ...base, stepPending: 1 })).toMatchObject({ bucket: "te_necesita", label: "Paso del trabajo por confirmar" });
    expect(caseState({ ...base, order: { status: "presupuestada" } }).label).toBe("Presupuesto por aprobar");
    expect(caseState({ ...base, order: { status: "hecha" } }).label).toBe("Comprobar el trabajo");
    expect(caseState({ ...base, order: { status: "rechazada" } }).bucket).toBe("te_necesita");
    expect(caseState({ ...base, pendingApproval: 2 }).label).toBe("2 mensajes por aprobar");
  });
  it("un mensaje sin entregar gana a todo lo demás", () => {
    expect(caseState({ ...base, failed: 1, needsReply: true, order: { status: "programada" } }).label).toBe("Mensaje sin entregar");
  });
  it("esperando a otro", () => {
    expect(caseState({ ...base, order: { status: "enviada" } })).toMatchObject({ bucket: "esperando", label: "Esperando al proveedor" });
    expect(caseState({ ...base, last: { direction: "saliente", who: "Marc Ribas" } }).label).toBe("Esperando a Marc");
  });
  it("en marcha", () => {
    expect(caseState({ ...base, order: { status: "programada" } })).toMatchObject({ bucket: "en_marcha", label: "Cita programada", tone: "ok" });
    expect(caseState(base)).toMatchObject({ bucket: "en_marcha", label: "En curso" });
  });
});

import { when } from "@/components/panel/CaseBoard";
describe("hora relativa de la bandeja", () => {
  const now = Date.parse("2026-12-18T12:00:00Z");
  it("minutos, horas, ayer y fecha corta", () => {
    expect(when("2026-12-18T11:59:50Z", now)).toBe("ahora");
    expect(when("2026-12-18T11:55:00Z", now)).toBe("5 min");
    expect(when("2026-12-18T10:00:00Z", now)).toBe("2 h");
    expect(when("2026-12-17T08:00:00Z", now)).toBe("ayer");
    expect(when("2026-12-12T08:00:00Z", now)).toBe("12 dic");
    expect(when("2026-12-18T10:00:00Z", now, true)).toBe("2 h");
  });
});

import { describe, expect, it } from "vitest";
import { agentSpec, canPromote, CATALOG, rowView, sameAsProposed, decide, effective, fromAgent, parseRule, shouldDemote, specOf, stats, toAgent, type Outcome } from "./decision-core";
import { WRITE_TOOLS } from "./agent-core";

const s = (scope: "gestor" | "asistente", key: string) => specOf(scope, key)!;
const many = (ok: number, bad: number): Outcome[] => [...Array(ok).fill("tal_cual"), ...Array(bad).fill("corregida")];

describe("reglas de decisión", () => {
  it("el modo sale del riesgo si la agencia no elige", () => {
    expect(effective(s("asistente", "proponer_contacto"), null).mode).toBe("sola");
    expect(effective(s("gestor", "responder_libre"), null).mode).toBe("propuesta");
    expect(effective(s("gestor", "legal"), null).mode).toBe("persona");
    expect(effective(s("gestor", "responder_libre"), { risk: "bajo" }).mode).toBe("sola");
  });
  it("el suelo fijo nunca deja una acción en «sola»", () => {
    expect(effective(s("gestor", "legal"), { mode: "sola" }).mode).toBe("propuesta");
    expect(() => parseRule(s("gestor", "legal"), { mode: "sola" })).toThrow();
    expect(decide(s("gestor", "primer_mensaje"), { risk: "bajo" }).mode).not.toBe("sola");
  });
  it("por encima del umbral decide el propietario", () => {
    const d = decide(s("gestor", "presupuesto"), null, { amount: 380, threshold: 300 });
    expect(d).toMatchObject({ mode: "persona", who: "propietario" });
    expect(decide(s("gestor", "presupuesto"), null, { amount: 200, threshold: 300 }).who).toBe("gestor");
    expect(decide(s("gestor", "encargar"), { mode: "sola", limits: { max_eur: 150 } }, { amount: 200 }).mode).toBe("persona");
  });
  it("fuera de horario espera a una persona", () => {
    const night = new Date("2026-12-18T23:30:00Z"); // 00:30 en Madrid
    const rule = { mode: "sola" as const, limits: { from: "09:00", to: "21:00" } };
    expect(decide(s("gestor", "responder_plantilla"), rule, { at: night }).mode).toBe("propuesta");
    expect(decide(s("gestor", "responder_plantilla"), rule, { at: new Date("2026-12-18T10:00:00Z") }).mode).toBe("sola");
  });
  it("una duda con motivo lo pasa a una persona y lo explica", () => {
    const d = decide(s("gestor", "responder_plantilla"), null, { doubts: ["falta_inmueble"] });
    expect(d.mode).toBe("persona");
    expect(d.reasons[0][0]).toMatch(/inmueble/);
  });
  it("la autonomía se gana con 50 propuestas y un 98 % tal cual, y se pierde si se corrige", () => {
    const spec = s("gestor", "responder_libre");
    expect(canPromote(spec, "propuesta", many(49, 0))).toBe(false);
    expect(canPromote(spec, "propuesta", many(49, 1))).toBe(true);
    expect(canPromote(spec, "propuesta", many(48, 2))).toBe(false);
    expect(canPromote(s("gestor", "legal"), "propuesta", many(50, 0))).toBe(false);
    expect(shouldDemote("sola", ["corregida", "tal_cual", "descartada"])).toBe(true);
    expect(shouldDemote("sola", ["corregida", ...many(19, 0)])).toBe(false);
    expect(stats(many(3, 1))).toEqual({ n: 4, ok: 3, rate: 0.75 });
  });
  it("valida importes y horarios", () => {
    expect(parseRule(s("gestor", "encargar"), { max_eur: "150 €" }).limits).toEqual({ max_eur: 150 });
    expect(() => parseRule(s("gestor", "encargar"), { max_eur: "-3" })).toThrow();
    expect(() => parseRule(s("gestor", "responder_libre"), { from: "9", to: "21:00" })).toThrow();
    expect(parseRule(s("gestor", "proponer_cita"), { from: "09:00", to: "20:00" }).limits).toEqual({ from: "09:00", to: "20:00" });
  });
  it("traduce la autonomía de los agentes sin perder nada", () => {
    for (const a of ["automatico", "aprobacion", "borrador"]) expect(toAgent(fromAgent(a))).toBe(a);
  });
  it("cada acción de escritura del asistente tiene su regla", () => {
    const keys = new Set(CATALOG.asistente.actions.map((a) => a.key));
    for (const tool of WRITE_TOOLS) expect(keys.has(tool), tool).toBe(true);
  });
  it("las acciones de un agente respetan sus opciones de autonomía", () => {
    const a = agentSpec({ key: "preparar_anuncio", label: ["x", "x"], def: "borrador", options: ["borrador", "automatico"] });
    expect(a.risk).toBe("alto");
    expect(a.modes).toEqual(["sola", "persona"]);
    expect(agentSpec({ key: "y", label: ["y", "y"], def: "aprobacion" }).modes).toEqual(["sola", "propuesta", "persona"]);
  });
  it("la fila de la página: suelo sin «sola», umbral del propietario y aviso de autonomía ganada", () => {
    const pres = rowView("gestor", s("gestor", "presupuesto"), null, [], { threshold: 300 });
    expect(pres.modes).not.toContain("sola");
    expect(pres.values.max_eur).toBe(300);
    const libre = rowView("gestor", s("gestor", "responder_libre"), null, many(49, 1));
    expect(libre.promote).toBe(true);
    expect(libre.stats).toEqual({ n: 50, ok: 49 });
    const agent = rowView("documentacion", agentSpec({ key: "r", label: ["r", "r"], def: "aprobacion" }), null, ["corregida", "tal_cual", "corregida"], { agentMode: "sola" });
    expect(agent.mode).toBe("sola");
    expect(agent.demote).toBe(true);
    expect(rowView("gestor", s("gestor", "encargar"), { mode: "persona" }, []).custom).toBe(true);
  });
  it("«tal cual» ignora espacios de sobra y campos vacíos, pero no cambios reales", () => {
    expect(sameAsProposed("Hola  Marc,\n gracias", "Hola Marc, gracias")).toBe(true);
    expect(sameAsProposed({ a: "x", b: null }, { a: "x " })).toBe(true);
    expect(sameAsProposed({ a: "x" }, { a: "y" })).toBe(false);
    expect(sameAsProposed("Hola", "Hola, Marc")).toBe(false);
  });
});

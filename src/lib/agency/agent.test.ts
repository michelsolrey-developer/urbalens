import { describe, expect, it } from "vitest";
import { decisionNote, dueIso, matchedTerms, matches, norm, parseInput, toolDefinitions, toolJson, WRITE_TOOLS } from "./agent-core";

describe("búsqueda de texto", () => {
  it("ignora mayúsculas y acentos", () => {
    expect(norm("Platja de la Barceloneta, ÁTICO")).toBe("platja de la barceloneta, atico");
    expect(matches(["Busca ático cerca de la Platja"], ["playa", "platja"])).toBe(true);
    expect(matches(["Piso en Gràcia"], ["playa", "mar"])).toBe(false);
    expect(matches(["lo que sea"], [])).toBe(true);
    expect(matchedTerms(["Primera línea de mar, Barceloneta"], ["playa", "mar", "Barceloneta"])).toEqual(["mar", "Barceloneta"]);
  });
  it("términos de una letra no cuentan", () => {
    expect(matches(["casa"], ["a"])).toBe(true); // se ignora y no filtra
  });
});

describe("entradas de las herramientas", () => {
  it("valida y rechaza con un mensaje legible", () => {
    expect(parseInput("buscar_oportunidades", { terminos: ["playa"], tipo: "comprador" }).ok).toBe(true);
    const bad = parseInput("ver_contacto", { id: "123" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toMatch(/id/);
  });
  it("una solicitud lleva un contacto existente o uno nuevo, no los dos", () => {
    const nuevo = { nombre: "Julie Pineda", telefono: "600 000 000" };
    expect(parseInput("registrar_solicitud", { contacto_nuevo: nuevo, nota: "Busca loft" }).ok).toBe(true);
    expect(parseInput("registrar_solicitud", { nota: "x" }).ok).toBe(false);
    expect(parseInput("registrar_solicitud", { contacto_id: "0b0c9c0e-1111-4222-8333-444455556666", contacto_nuevo: nuevo }).ok).toBe(false);
  });
  it("los roles del contacto tienen valor por defecto", () => {
    const r = parseInput("proponer_contacto", { nombre: "Pau" });
    expect(r.ok && r.data.roles).toEqual([]);
  });
});

describe("definiciones para la API", () => {
  it("todas las herramientas con esquema de objeto y sin $schema", () => {
    const t = toolDefinitions();
    expect(t).toHaveLength(14);
    for (const x of t) { expect(x.input_schema.type).toBe("object"); expect("$schema" in x.input_schema).toBe(false); expect(x.description.length).toBeGreaterThan(20); }
    expect(t.filter((x) => WRITE_TOOLS.has(x.name)).every((x) => /confirm/.test(x.description))).toBe(true);
  });
});

describe("utilidades", () => {
  it("fechas de agenda en hora de Madrid (invierno y verano)", () => {
    expect(dueIso("2026-11-20")).toBe("2026-11-20T08:00:00.000Z");
    expect(dueIso("2026-07-20T17:30")).toBe("2026-07-20T15:30:00.000Z");
    expect(dueIso("mañana")).toBeNull();
    expect(dueIso(null)).toBeNull();
  });
  it("recorta resultados enormes avisando al modelo", () => {
    const out = JSON.parse(toolJson({ x: "a".repeat(100) }, 50));
    expect(out.aviso).toMatch(/recortado/);
  });
  it("nota de decisión para el historial", () => {
    const a = { id: "1", type: "proponer_contacto" as const, input: {}, status: "hecha" as const, created_at: "", result: { text: "contacto «Ana» (id x)" } };
    expect(decisionNote(a)).toBe("[Nota del sistema] La persona ha confirmado «crear contacto»: contacto «Ana» (id x).");
    expect(decisionNote({ ...a, status: "descartada" })).toMatch(/descartado/);
  });
});

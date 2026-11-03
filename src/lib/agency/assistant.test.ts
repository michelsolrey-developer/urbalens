import { describe, expect, it } from "vitest";
import { buildContext, isValidChoice, operationFromReport, toCandidates, unitLabel } from "./assistant-core";
import type { ReportSections } from "@/lib/report/types";

describe("asistente · viviendas del Catastro", () => {
  it("nombra planta y puerta como se dicen en Barcelona", () => {
    expect(unitLabel({ staircase: "1", floor: "03", door: "02" })).toBe("Escalera 1 · Planta 3 · Puerta 2");
    expect(unitLabel({ floor: "00", door: "01" })).toBe("Bajos · Puerta 1");
    expect(unitLabel({ floor: "PR", door: "2" })).toBe("Principal · Puerta 2");
    expect(unitLabel({ floor: "-1" })).toBe("Sótano 1");
    expect(unitLabel({})).toBe("Inmueble único de la finca");
  });

  it("ordena de abajo arriba y por puerta", () => {
    const units = [
      { ref: "0427610DF3802G0004AA", address: null, floor: "02", door: "02" },
      { ref: "0427610DF3802G0001AA", address: null, floor: "00", door: "01" },
      { ref: "0427610DF3802G0003AA", address: null, floor: "02", door: "01" },
      { ref: "0427610DF3802G0002AA", address: null, floor: "PR", door: "01" },
      { ref: "0427610DF3802G0005AA", address: null, floor: "AT", door: "01" },
    ];
    expect(toCandidates(units).map((c) => c.label)).toEqual(["Bajos · Puerta 1", "Principal · Puerta 1", "Planta 2 · Puerta 1", "Planta 2 · Puerta 2", "Ático · Puerta 1"]);
  });

  it("solo acepta una referencia de la finca encontrada", () => {
    const cands = toCandidates([{ ref: "0427610DF3802G0001AA", address: null, floor: "01", door: "01" }]);
    expect(isValidChoice("0427610 DF3802G 0001 AA", cands, "0427610DF3802G")).toBe(true);
    expect(isValidChoice("9999999DF3802G0001AA", cands, "0427610DF3802G")).toBe(false);
    expect(isValidChoice("0427610DF3802G", cands, "0427610DF3802G")).toBe(false);
    expect(isValidChoice("0427610DF3802G0009ZZ", [], "0427610DF3802G")).toBe(true);
  });
});

describe("asistente · expediente para el modelo", () => {
  it("incluye los datos con su fuente y recorta las listas largas", () => {
    const sections = {
      edificio: [{ id: "huts", title: "Pisos turísticos en el edificio", level: "red", detail: "2 viviendas de uso turístico.", source: "Open Data BCN" }],
      riesgos: [], futuro: [], mercado: [{ label: "Alquiler medio", value: "1.141 €/mes", source: "Incasòl" }],
      cerca: Array.from({ length: 50 }, (_, i) => ({ kind: "escola", label: "Escuela", name: `E${i}`, distanceM: i * 10 })),
    } as unknown as ReportSections;
    const ctx = JSON.parse(buildContext({ address: "Carrer de Verdi 34", ref_catastral: "0427610DF3802G0001AA", built_m2: 78, year_built: 1960, floor: "03", door: "01", use: "Residencial" }, sections, { red: 1, amber: 0, green: 0, unknown: 0, issues: [] }));
    expect(ctx.inmueble.referencia_catastral).toBe("0427610DF3802G0001AA");
    expect(ctx.edificio[0]).toMatchObject({ nivel: "red", fuente: "Open Data BCN" });
    expect(ctx.mercado[0].fuente).toBe("Incasòl");
    expect(ctx.cerca).toHaveLength(30);
  });
});

describe("asistente · añadir a la cartera", () => {
  it("respeta la operación elegida al confirmar", () => {
    expect(operationFromReport({ kind: "alquiler", input: { kind: "alquiler" } })).toBe("alquiler");
    expect(operationFromReport({ kind: "compra", input: { kind: "compra" } })).toBe("venta");
    expect(operationFromReport({ kind: "alquiler", input: null })).toBe("alquiler");
    expect(operationFromReport(null)).toBe("venta");
  });
});

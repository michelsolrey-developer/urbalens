import { describe, expect, it } from "vitest";
import { readableAddress, titleCase, unitPlain } from "./address";

describe("dirección legible", () => {
  it("piso con planta y puerta", () => {
    expect(readableAddress("CL TAULAT 57 Pl:02 Pt:01 08005 BARCELONA (BARCELONA)")).toEqual({ line: "Calle Taulat 57, 2.º 1.ª", place: "08005 Barcelona" });
  });
  it("bajos, escalera y provincia distinta del municipio", () => {
    expect(readableAddress("AV DIAGONAL 600 Es:B Pl:BJ Pt:02 08950 ESPLUGUES DE LLOBREGAT (BARCELONA)")).toEqual({ line: "Avenida Diagonal 600, escalera B bajos 2.ª", place: "08950 Esplugues de Llobregat (Barcelona)" });
  });
  it("finca entera y nombres con artículo", () => {
    expect(readableAddress("CL VERDI 32 N2-34 08012 BARCELONA (BARCELONA)").line).toBe("Calle Verdi 32");
    expect(titleCase("RAMBLA DE CATALUNYA")).toBe("Rambla de Catalunya");
    expect(titleCase("D'ARAGO")).toBe("D'Arago");
    expect(titleCase("PLAÇA DE L'ANGEL")).toBe("Plaça de l'Angel");
  });
  it("en inglés", () => {
    expect(readableAddress("CL TAULAT 57 Pl:AT Pt:A 08005 BARCELONA (BARCELONA)", "en").line).toBe("Calle Taulat 57, attic door A");
  });
  it("si no se reconoce, tal cual", () => {
    expect(readableAddress("Carrer de Mallorca 220")).toEqual({ line: "Carrer de Mallorca 220", place: null });
  });
  it("partícula inicial en minúscula y nombres muy largos", () => {
    const a = readableAddress("CL DE SANT JOAN DE LA SALLE 1234B Es:A Pl:SA Pt:IZ 08960 SANT JUST DESVERN (BARCELONA)");
    expect(a.line).toBe("Calle de Sant Joan de la Salle 1234B, escalera A sobreático izquierda");
    expect(a.place).toBe("08960 Sant Just Desvern (Barcelona)");
  });
});

describe("inmueble en lenguaje normal", () => {
  it("planta y puerta como se dicen", () => {
    expect(unitPlain("Planta 3 · Puerta 2")).toBe("3.º 2.ª");
    expect(unitPlain("Planta 02, puerta 01")).toBe("2.º 1.ª");
    expect(unitPlain("Escalera 1 · Bajos · Puerta 1")).toBe("Escalera 1 · bajos 1.ª");
    expect(unitPlain("Ático · Puerta 2")).toBe("Ático 2.ª");
    expect(unitPlain("Sótano 1")).toBe("Sótano 1");
    expect(unitPlain("Planta 4 · Puerta IZ")).toBe("4.º izquierda");
    expect(unitPlain("Inmueble único de la finca")).toBe("Único inmueble de la finca");
    expect(unitPlain("Planta 3 · Puerta 2", "en")).toBe("Floor 3 door 2");
  });
  it("lo que no reconoce lo deja igual", () => {
    expect(unitPlain("Local A")).toBe("Local A");
  });
});

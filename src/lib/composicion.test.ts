import { describe, expect, it } from "vitest";
import { cabe, centradoH, centradoV, cerca, desborde, jerarquia, luminancia, tactil } from "./composicion";

const P = { w: 1360, h: 900, scrollW: 1360 };

describe("composición", () => {
  it("centrado horizontal", () => {
    expect(centradoH("la tarjeta", { x: 494, y: 0, w: 372, h: 10 }, P)).toBeNull();
    expect(centradoH("la tarjeta", { x: 160, y: 0, w: 440, h: 10 }, P)?.detalle).toContain("izquierda");
  });
  it("centrado vertical", () => {
    expect(centradoV("el bloque", { x: 0, y: 200, w: 10, h: 500 }, P)).toBeNull();
    expect(centradoV("el bloque", { x: 0, y: 40, w: 10, h: 400 }, P)?.detalle).toContain("por encima");
    expect(centradoV("el bloque", { x: 0, y: 0, w: 10, h: 2000 }, P)).toBeNull();
  });
  it("proximidad", () => {
    const logo = { x: 0, y: 100, w: 10, h: 30 };
    expect(cerca("el logo", logo, "la tarjeta", { x: 0, y: 140, w: 10, h: 10 }, 24)).toBeNull();
    expect(cerca("el logo", logo, "la tarjeta", { x: 0, y: 300, w: 10, h: 10 }, 24)?.detalle).toContain("170 px");
  });
  it("cabe sin scroll", () => {
    expect(cabe("la tarjeta", { x: 0, y: 100, w: 10, h: 700 }, P)).toBeNull();
    expect(cabe("la tarjeta", { x: 0, y: 300, w: 10, h: 700 }, P)?.detalle).toContain("100 px");
  });
  it("jerarquía: el secundario pesa menos en algo", () => {
    const boton = { size: 15, weight: 500, luminance: 0.01 };
    expect(jerarquia("Entrar", boton, "¿La has olvidado?", { size: 13, weight: 400, luminance: 0.12 })).toBeNull();
    expect(jerarquia("Entrar", boton, "¿La has olvidado?", { size: 15, weight: 500, luminance: 0.01 })?.regla).toBe("jerarquía");
  });
  it("desborde y zona táctil", () => {
    expect(desborde({ w: 390, h: 844, scrollW: 420 })?.detalle).toContain("420");
    expect(desborde({ w: 390, h: 844, scrollW: 390 })).toBeNull();
    expect(tactil([{ nombre: "Mostrar", w: 80, h: 40 }, { nombre: "Entrar", w: 300, h: 44 }])).toHaveLength(1);
    expect(tactil([{ nombre: "Redondeo", w: 88, h: 43.6 }])).toHaveLength(0);
  });
  it("luminancia", () => {
    expect(luminancia("rgb(255, 255, 255)")).toBeCloseTo(1);
    expect(luminancia("rgb(0, 0, 0)")).toBe(0);
    expect(luminancia("rgb(94, 100, 97)")).toBeGreaterThan(luminancia("rgb(20, 22, 21)"));
  });
});

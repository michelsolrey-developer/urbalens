import { describe, expect, it } from "vitest";
import { iteDue, iteCheck } from "./ite";
import { computeCost } from "./cost";
import { checkRent } from "./rent";
import { summarize } from "./summary";

describe("ITE", () => {
  it("edificio de 1928: obligatoria desde 2012 y próxima en 2032 (en 2026)", () => {
    const r = iteDue(1928, new Date("2026-11-02"));
    expect(r.firstDue).toBe(2012);
    expect(r.nextDue).toBe(2032);
    expect(r.mandatory).toBe(true);
  });
  it("edificio de 2004: primera ITE en 2049, verde", () => {
    expect(iteDue(2004, new Date("2026-11-02"))).toEqual({ firstDue: 2049, nextDue: 2049, mandatory: false });
    expect(iteCheck(2004, new Date("2026-11-02")).level).toBe("green");
  });
  it("sin año: desconocido", () => {
    expect(iteCheck(undefined).level).toBe("unknown");
  });
});

describe("Coste", () => {
  it("ITP sobre el mayor entre precio y valor de referencia", () => {
    const r = computeCost({ price: 300_000, referenceValue: 320_000, usefulM2: 60, cadastralValue: 60_000, kwhPerM2Year: 100, communityMonthly: 50 });
    expect(r.itp).toBeCloseTo(32_000);
    expect(r.assumptions).toHaveLength(0);
    expect(r.rows).toHaveLength(10);
  });
  it("IBI del primer año = 0,66% del valor catastral", () => {
    const r = computeCost({ price: 300_000, usefulM2: 60, cadastralValue: 100_000, years: 1 });
    expect(r.rows[0].ibi).toBeCloseTo(660);
  });
  it("derrama solo en su año", () => {
    const r = computeCost({ price: 300_000, usefulM2: 60, levy: { amount: 9_500, year: 2 } });
    expect(r.rows[2].levy).toBe(9_500);
    expect(r.running.levy).toBe(9_500);
  });
});

describe("Renta", () => {
  it("gran tenedor por encima del índice", () => {
    const r = checkRent({ usefulM2: 65, askedRent: 1350, indexEurM2: 16.2, contract: "habitual", owner: "gran" });
    expect(r.basis).toBe("indice");
    expect(r.limit).toBe(1055);
    expect(r.over).toBe(295);
  });
  it("pequeño propietario con renta anterior", () => {
    const r = checkRent({ usefulM2: 65, askedRent: 1000, indexEurM2: 16.2, contract: "habitual", owner: "pequeno", previousRent: 1000 });
    expect(r.basis).toBe("renta_anterior");
    expect(r.limit).toBe(1021);
    expect(r.over).toBeLessThan(0);
  });
  it("temporada usa el índice aunque sea pequeño propietario", () => {
    const r = checkRent({ usefulM2: 50, askedRent: 1500, indexEurM2: 18, contract: "temporada", owner: "pequeno", previousRent: 900 });
    expect(r.basis).toBe("indice");
  });
});

describe("Resumen", () => {
  it("cuenta niveles y ordena asuntos por gravedad", () => {
    const s = summarize([
      { id: "a", title: "A", level: "green", detail: "ok", source: "x" },
      { id: "b", title: "B", level: "red", detail: "mal", source: "x" },
      { id: "c", title: "C", level: "amber", detail: "ojo", source: "x" },
    ]);
    expect([s.red, s.amber, s.green]).toEqual([1, 1, 1]);
    expect(s.issues[0].level).toBe("red");
  });
});

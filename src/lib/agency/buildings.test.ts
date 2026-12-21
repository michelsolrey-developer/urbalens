import { describe, expect, it } from "vitest";
import { floorRank, iteStatus, roomsError, typeFromUse, unitLabel, unitMix } from "./buildings-core";

describe("unidades del Catastro", () => {
  it("nombra planta y puerta como se dice en España", () => {
    expect(unitLabel({ floor: "01", door: "01" })).toBe("1.º 1.ª");
    expect(unitLabel({ floor: "00", door: "02" })).toBe("Bajos 2");
    expect(unitLabel({ floor: "BJ", door: "" })).toBe("Bajos");
    expect(unitLabel({ floor: "AT", door: "" })).toBe("Ático");
    expect(unitLabel({ floor: "EN", door: "1" })).toBe("Entresuelo 1");
    expect(unitLabel({ floor: "-1", door: "04" })).toBe("Sótano 1 · 4");
    expect(unitLabel({ staircase: "B", floor: "03", door: "A" })).toBe("Esc. B · 3.º A");
    expect(unitLabel({})).toBe("Unidad");
  });
  it("ordena de sótanos a ático", () => {
    const fl = ["AT", "02", "-1", "00", "PR", "01", "EN", "SA"];
    expect([...fl].sort((a, b) => floorRank(a) - floorRank(b))).toEqual(["-1", "00", "EN", "PR", "01", "02", "AT", "SA"]);
  });
  it("saca el tipo del uso del Catastro", () => {
    expect(typeFromUse("Residencial", 72, "01")).toBe("piso");
    expect(typeFromUse("Residencial", 95, "AT")).toBe("atico");
    expect(typeFromUse("Comercial", 86)).toBe("local");
    expect(typeFromUse("Oficinas", 120)).toBe("oficina");
    expect(typeFromUse("Almacén-Estacionamiento", 12)).toBe("garaje");
    expect(typeFromUse("Almacén-Estacionamiento", 5)).toBe("trastero");
    expect(typeFromUse("Cultural", 300)).toBe("otro");
  });
  it("resume la mezcla de unidades sin contar habitaciones", () => {
    expect(unitMix(["piso", "piso", "atico", "local", "garaje", "habitacion", null])).toEqual(["3 viviendas", "1 local", "1 garaje", "1 otra"]);
  });
});

describe("ITE", () => {
  const T = "2026-12-21";
  it("caducada, próxima, vigente o desfavorable según las fechas", () => {
    expect(iteStatus({ ite_next: "2025-03-01" }, T)).toMatchObject({ tone: "no", text: "Caducada (2025)" });
    expect(iteStatus({ ite_next: "2027-02-15" }, T)).toMatchObject({ tone: "warn", text: "Vence en 2 meses" });
    expect(iteStatus({ ite_last: "2021-03-10", ite_next: "2031-03-10" }, T)).toMatchObject({ tone: "ok", text: "Vigente hasta 2031" });
    expect(iteStatus({ ite_last: "2024-01-01", ite_result: "desfavorable" }, T).tone).toBe("no");
  });
  it("en Cataluña calcula la próxima: 10 años tras la última y a los 45 años sin ninguna", () => {
    expect(iteStatus({ province: "08", ite_last: "2015-05-01" }, T)).toMatchObject({ tone: "no", due: "2025-05-01" });
    expect(iteStatus({ province: "08", year_built: 2004 }, T)).toMatchObject({ tone: "ok", text: "No obligatoria hasta 2049" });
    expect(iteStatus({ province: "08", year_built: 1928 }, T)).toMatchObject({ tone: "no", text: "Obligatoria y sin datos" });
  });
  it("fuera de Cataluña, sin fechas no decide", () => {
    expect(iteStatus({ province: "28", year_built: 1928 }, T)).toEqual({ tone: "", text: "Sin datos", due: null });
  });
});

describe("habitaciones", () => {
  const r = (name: string, m2: number | null = 10, rent: number | null = 400) => ({ name, m2, rent });
  it("valida número, nombres, superficie y renta", () => {
    expect(roomsError([r("H1"), r("H2"), r("H3")], 72)).toBeNull();
    expect(roomsError([r("H1")], 72)).toMatch(/entre 2 y 12/);
    expect(roomsError([r("H1"), r("h1")], 72)).toMatch(/mismo nombre/);
    expect(roomsError([r("H1", 2), r("H2")], 72)).toMatch(/4 a 80/);
    expect(roomsError([r("H1", 40), r("H2", 40)], 72)).toMatch(/suman 80/);
    expect(roomsError([r("H1", null, 0), r("H2")], null)).toMatch(/mayor que cero/);
  });
});

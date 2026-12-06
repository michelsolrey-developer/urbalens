import { describe as group, expect, it } from "vitest";
import { describe, needsHelp, parseRequest } from "./request-parse";

group("pedir el informe escribiendo o hablando", () => {
  it("dirección con planta y puerta abreviadas, precio y metros", () => {
    expect(parseRequest("Carrer de Mallorca 220, 3º 1ª, 389.000 €, 75 m2")).toEqual({ query: "Carrer de Mallorca 220", floor: "3", door: "1", price: "389000", advertisedM2: "75" });
  });
  it("lo dictado: ordinales en palabras y operación", () => {
    const p = parseRequest("quiero comprar en calle Sants 45 tercero primera por 250.000 euros");
    expect(p).toMatchObject({ kind: "compra", floor: "3", door: "1", price: "250000" });
    expect(p.query).toMatch(/calle Sants 45/);
  });
  it("alquiler con precio al mes", () => {
    expect(parseRequest("Gran Via 600 planta 2 puerta B, 1.200 € al mes")).toMatchObject({ query: "Gran Via 600", floor: "2", door: "B", price: "1200", kind: "alquiler" });
  });
  it("ático, bajos y precio en miles", () => {
    expect(parseRequest("Calle Alcalá 120, ático 2, 450k €")).toMatchObject({ floor: "AT", door: "2", price: "450000" });
    expect(parseRequest("Calle Mayor 3 bajo B")).toMatchObject({ query: "Calle Mayor 3", floor: "0", door: "B" });
  });
  it("una referencia catastral pasa tal cual", () => {
    const p = parseRequest("9872023VH5797S0001WX");
    expect(p.query).toBe("9872023VH5797S0001WX");
    expect(needsHelp(p)).toBe(false);
  });
  it("sin número de portal pide ayuda a la IA", () => {
    expect(needsHelp(parseRequest("el piso de la esquina de enfrente del mercado de Sant Antoni"))).toBe(true);
    expect(needsHelp(parseRequest("Carrer de Mallorca 220, 3º 1ª"))).toBe(false);
  });
  it("resume lo entendido", () => {
    expect(describe(parseRequest("Gran Via 600 2º B 1.200 euros al mes"))).toEqual(["alquiler", "planta 2", "puerta B", "1.200 €/mes"]);
  });
});

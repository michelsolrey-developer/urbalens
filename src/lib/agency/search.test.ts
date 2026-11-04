import { describe, expect, it } from "vitest";
import { ilikeSafe, matchAll, score, tokens } from "./search-core";

describe("búsqueda del panel", () => {
  it("palabras sin acentos ni palabras vacías", () => {
    expect(tokens("Carrer de Gràcia 34")).toEqual(["carrer", "gracia", "34"]);
    expect(tokens("  Michel  ")).toEqual(["michel"]);
    expect(tokens("de la")).toEqual(["de", "la"]); // si solo hay palabras vacías, se usan
    expect(tokens("")).toEqual([]);
  });
  it("todas las palabras en cualquier dato del registro", () => {
    const h = ["Carrer del Taulat 57, Bajo", "el Poblenou, Sant Martí", "Michel Soler Reyes michel@x.es 600111222"];
    expect(matchAll(h, tokens("michel poblenou"))).toBe(true);
    expect(matchAll(h, tokens("taulat 57"))).toBe(true);
    expect(matchAll(h, tokens("michel gracia"))).toBe(false);
    expect(matchAll(h, tokens("sant marti"))).toBe(true);
  });
  it("teléfonos con o sin espacios ni prefijo", () => {
    const h = ["Julie", "+34 600 111 222"];
    expect(matchAll(h, tokens("600111222"))).toBe(true);
    expect(matchAll(["Julie", "600111222"], tokens("+34600111222"))).toBe(true);
    expect(matchAll(["Julie", "600111222"], tokens("600 111 222"))).toBe(true);
  });
  it("puntúa más lo que empieza por la búsqueda", () => {
    expect(score("Michel Soler", tokens("mich"))).toBeGreaterThan(score("Ana Michel", tokens("mich")));
  });
  it("limpia los caracteres especiales de los filtros", () => {
    expect(ilikeSafe("a%b,(c)")).toBe("a b  c");
  });
});

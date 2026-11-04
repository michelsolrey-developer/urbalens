import { describe, expect, it } from "vitest";
import { applyStrings, collectStrings, hashOf, parseTranslations } from "./translate-core";

describe("traducción de informes", () => {
  const rep = {
    sections: { edificio: [{ id: "ite", level: "amber", title: "Inspección técnica", detail: "Debe pasar la ITE.", source: "Ajuntament", url: "https://x", ask: "¿Tiene la ITE?" }], mercado: [{ label: "Alquiler medio", value: "1.141 €/mes", source: "Incasòl" }] },
    summary: { red: 0, issues: [{ level: "amber", text: "Debe pasar la ITE." }] },
  };
  it("recoge solo los textos legibles, sin duplicados", () => {
    expect(collectStrings(rep)).toEqual(["Inspección técnica", "Debe pasar la ITE.", "¿Tiene la ITE?", "Alquiler medio", "1.141 €/mes"]);
  });
  it("coloca las traducciones y deja el resto igual", () => {
    const m = new Map([["Inspección técnica", "Building inspection"], ["Debe pasar la ITE.", "It needs an ITE."]]);
    const out = applyStrings(rep, m);
    expect(out.sections.edificio[0].title).toBe("Building inspection");
    expect(out.summary.issues[0].text).toBe("It needs an ITE.");
    expect(out.sections.edificio[0].source).toBe("Ajuntament");
    expect(out.sections.edificio[0].url).toBe("https://x");
    expect(out.sections.mercado[0].label).toBe("Alquiler medio"); // sin traducción, se queda
  });
  it("huella estable y lectura estricta de la respuesta", () => {
    expect(hashOf(rep)).toBe(hashOf(JSON.parse(JSON.stringify(rep))));
    expect(hashOf(rep)).not.toBe(hashOf({ ...rep, summary: { red: 1 } }));
    expect(parseTranslations('Aquí va: ["a", "b"]', 2)).toEqual(["a", "b"]);
    expect(parseTranslations('["a"]', 2)).toBeNull();
    expect(parseTranslations("nada", 1)).toBeNull();
  });
});

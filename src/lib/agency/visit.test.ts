import { describe, expect, it } from "vitest";
import { contactLinks, nextVisit, prepFacts, prepQuestions } from "./visit-core";
import type { ReportSections } from "@/lib/report/types";

const sections = {
  edificio: [
    { id: "uso", title: "Uso residencial", level: "green", detail: "Vivienda según el Catastro.", source: "Catastro" },
    { id: "ite", title: "Inspección técnica del edificio", level: "amber", detail: "El edificio tiene más de 45 años y no consta ITE.", source: "Ajuntament", ask: "¿Ha pasado el edificio la ITE? Pide el informe al administrador." },
  ],
  riesgos: [
    { id: "huts", title: "Pisos turísticos en el edificio", level: "red", detail: "Hay 3 viviendas de uso turístico en la finca.", source: "Open Data BCN" },
    { id: "ruido", title: "Ruido", level: "unknown", detail: "Sin datos.", source: "Ajuntament" },
  ],
  futuro: [],
  mercado: [
    { label: "Zona de mercado residencial tensionado", value: "Sí", source: "Generalitat" },
    { label: "Precio medio de venta", value: "4.800 €/m²", source: "Notariado" },
  ],
} as unknown as ReportSections;

describe("preparar la visita", () => {
  it("lo que ya sabemos, con su fuente", () => {
    const f = prepFacts({ builtM2: 75, yearBuilt: 1932, ref: "0718106DF2801H0010AB", floor: "3", door: "1", sections });
    expect(f.map((x) => x.label)).toEqual(["Superficie construida", "Año de construcción", "Vivienda", "Referencia catastral", "Uso residencial", "Zona de mercado residencial tensionado"]);
    expect(f[2].value).toBe("Planta 3, puerta 1");
  });

  it("lo que hay que confirmar: primero lo rojo, con la pregunta del informe o una genérica", () => {
    const q = prepQuestions({ sections, advertisedM2: 82, builtM2: 75 });
    expect(q.map((x) => x.level)).toEqual(["red", "amber", "amber"]);
    expect(q[0].question).toBe("Comprueba: pisos turísticos en el edificio.");
    expect(q.find((x) => x.source === "Ajuntament")?.question).toBe("¿Ha pasado el edificio la ITE? Pide el informe al administrador.");
    expect(q.some((x) => x.question.includes("82 m²"))).toBe(true);
    // Sin informe ni diferencia de superficie, no hay nada que preguntar.
    expect(prepQuestions({ sections: null, advertisedM2: 75, builtM2: 75 })).toEqual([]);
  });

  it("llamar, WhatsApp y cómo llegar", () => {
    expect(contactLinks("600 123 456", "Carrer de Verdi 34, Barcelona")).toEqual({ tel: "tel:600123456", whatsapp: "https://wa.me/34600123456", map: "https://www.google.com/maps/search/?api=1&query=Carrer%20de%20Verdi%2034%2C%20Barcelona" });
    expect(contactLinks("+34 611 222 333", null)).toMatchObject({ whatsapp: "https://wa.me/34611222333", map: null });
    expect(contactLinks(null, null)).toEqual({ tel: null, whatsapp: null, map: null });
  });

  it("la próxima visita, sin las hechas ni las antiguas", () => {
    const now = new Date("2026-11-10T12:00:00Z");
    const acts = [
      { id: "1", kind: "visita", due_at: "2026-11-12T16:00:00Z", done_at: null },
      { id: "2", kind: "visita", due_at: "2026-11-11T09:00:00Z", done_at: "2026-11-09T10:00:00Z" },
      { id: "3", kind: "tarea", due_at: "2026-11-10T13:00:00Z", done_at: null },
      { id: "4", kind: "visita", due_at: "2026-11-10T10:30:00Z", done_at: null },
      { id: "5", kind: "visita", due_at: "2026-11-01T10:00:00Z", done_at: null },
    ];
    expect(nextVisit(acts, now)?.id).toBe("4");
    expect(nextVisit([], now)).toBeNull();
  });
});

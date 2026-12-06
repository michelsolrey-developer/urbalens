import { describe, expect, it } from "vitest";
import { askAnswer, costAnswer, lifeAnswer, priceAnswer, signAnswer, visitVerdict, worst } from "./questions";
import type { Check, ReportInput, ReportSections } from "./types";

const c = (id: string, level: Check["level"], ask?: string): Check => ({ id, title: id, level, detail: `${id} detalle`, source: "Fuente", ask });
const S = (o: Partial<ReportSections> = {}): ReportSections => ({ edificio: [], riesgos: [], futuro: [], mercado: [], entorno: [], ...o });
const alquiler: ReportInput = { query: "x", kind: "alquiler", price: 1350 };
const fmt = (n: number) => `${n} €`;

describe("¿Lo visito?", () => {
  it("con problemas en rojo pide revisarlos antes de visitar", () => {
    const v = visitVerdict(S({ edificio: [c("ite", "red"), c("cee", "amber"), c("uso", "green")] }));
    expect(v.tone).toBe("problema");
    expect(v.short).toBe("Revisa 1 problema");
    expect(v.findings.map((f) => f.id)).toEqual(["ite", "cee", "uso"]);
  });
  it("solo con avisos: sí, con dudas, y añade un punto a favor si cabe", () => {
    const v = visitVerdict(S({ edificio: [c("huts", "amber"), c("uso", "green")], entorno: [c("ruido", "amber")] }));
    expect(v.tone).toBe("atencion");
    expect(v.short).toBe("Sí, con 2 dudas");
    expect(v.findings.map((f) => f.id)).toEqual(["huts", "ruido", "uso"]);
  });
  it("todo en verde: sí; sin datos: lo dice", () => {
    expect(visitVerdict(S({ edificio: [c("uso", "green")] })).tone).toBe("bien");
    expect(visitVerdict(S({ edificio: [c("uso", "unknown")] })).tone).toBe("sin_datos");
  });
  it("en inglés", () => {
    expect(visitVerdict(S({ edificio: [c("a", "amber")] }), "en").short).toBe("Yes, with one doubt");
  });
});

describe("¿Es buen precio?", () => {
  const tense = { label: "Zona de mercado residencial tensionado", value: "Sí", source: "Generalitat" };
  it("alquiler en zona tensionada: avisa del límite legal", () => {
    const a = priceAnswer(S({ mercado: [tense] }), alquiler);
    expect(a.tone).toBe("atencion");
    expect(a.metrics[0]).toBe(tense);
  });
  it("metros que no cuadran con Catastro", () => {
    expect(priceAnswer(S({ edificio: [c("superficie", "amber")] }), { ...alquiler, kind: "compra" }).short).toBe("Revisa los metros");
  });
  it("sin datos de mercado", () => {
    expect(priceAnswer(S(), alquiler).tone).toBe("sin_datos");
  });
  it("compra: precio por metro frente al valor tasado medio del municipio", () => {
    const vt = { label: "Valor tasado medio de la zona (tasaciones para hipoteca) · Barcelona", value: "4.602 €/m²", source: "MIVAU", eurM2: 4600 };
    const compra = { ...alquiler, kind: "compra" as const, price: 460000, advertisedM2: 80 };
    const a = priceAnswer(S({ mercado: [vt] }), compra);
    expect(a.short).toBe("25 % sobre el valor tasado");
    expect(a.tone).toBe("sin_datos");
    expect(a.answer).toMatch(/5\.750 €\/m².*4\.600 €\/m²/);
    expect(priceAnswer(S({ mercado: [vt] }), { ...compra, advertisedM2: undefined }, "es", 110).tone).toBe("bien");
    expect(priceAnswer(S({ mercado: [vt] }), { ...compra, price: 700000 }).tone).toBe("atencion");
    expect(a.bar).toEqual({ ask: 5750, ref: 4600, prev: undefined });
    // Ciudad grande: aunque esté por debajo de la media, no se da por bueno.
    const big = priceAnswer(S({ mercado: [{ ...vt, appraisals: 5519 }] }), { ...compra, price: 300000 });
    expect(big.tone).toBe("sin_datos");
    expect(big.answer).toMatch(/barrios muy distintos/);
    // En alquiler no se compara con un valor de compraventa.
    expect(priceAnswer(S({ mercado: [vt] }), { ...alquiler, advertisedM2: 80 }).short).not.toMatch(/tasado/);
  });
});

describe("¿Cuánto me costará?", () => {
  it("alquiler: renta + energía al mes; para entrar, de 1 a 3 meses", () => {
    const a = costAnswer(S({ energia: { kwhPerM2Year: 100, eurPerKwh: 0.2 } }), alquiler, 60, fmt);
    expect(a.monthly.map((m) => m.eur)).toEqual([1350, 55]);
    expect(a.answer).toContain("1405 €");
    expect(a.entry.map((e) => e.eur)).toEqual([1350, 2700]);
  });
  it("alquiler sin renta: pide indicarla", () => {
    expect(costAnswer(S(), { query: "x", kind: "alquiler" }, 60, fmt).tone).toBe("sin_datos");
  });
});

describe("Visita, entorno y firma", () => {
  it("las preguntas para la visita salen de las comprobaciones con pregunta", () => {
    const a = askAnswer(S({ edificio: [c("a", "green", "¿Y esto?"), c("b", "red", "¿Y aquello?"), c("c", "amber")] }));
    expect(a.items.map((i) => i.id)).toEqual(["b", "a"]);
    expect(a.short).toBe("2 preguntas");
  });
  it("entorno: cuenta los avisos y toma el peor estado", () => {
    expect(lifeAnswer(S({ entorno: [c("ruido", "amber"), c("aire", "green")] })).short).toBe("1 aviso");
    expect(worst([c("a", "green"), c("b", "red")])).toBe("problema");
  });
  it("documentos: la cédula solo donde es obligatoria; contrato en alquiler", () => {
    expect(signAnswer(alquiler, "cataluna").docs.map((d) => d.id)).toEqual(["nota", "cee", "cedula", "contrato"]);
    expect(signAnswer({ query: "x", kind: "compra" }, "madrid").docs.map((d) => d.id)).toEqual(["nota", "cee", "comunidad"]);
  });
});

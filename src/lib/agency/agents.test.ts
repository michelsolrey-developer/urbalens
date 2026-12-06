import { describe, expect, it } from "vitest";
import { CATALOG, DEFAULT_INSTRUCTIONS, RulesSchema, decide, defaultAutonomy, incomeRatio, protectedCriteria, type LeadContext } from "./agents-core";

const ctx = (o: Partial<LeadContext> = {}): LeadContext => ({ name: "Laura", message: "Somos dos", source: "Idealista", asset: { title: null, address: "Sant Magí 24", ref: "P-2041", rent: 1350, operation: "alquiler" }, ...o });

describe("límites fijos", () => {
  it("rechaza criterios sobre rasgos protegidos", () => {
    expect(protectedCriteria("No queremos extranjeros")).toEqual(["origen, nacionalidad o etnia"]);
    expect(protectedCriteria("Solo mujeres, mayores de 30")).toEqual(["sexo, orientación o identidad", "edad"]);
  });
  it("acepta criterios de solvencia y las propias reglas fijas en negativo", () => {
    expect(protectedCriteria(DEFAULT_INSTRUCTIONS.interesados!)).toEqual([]);
    expect(protectedCriteria("Nunca filtres por nacionalidad ni por edad. Ingresos ≥ 3 × renta.")).toEqual([]);
  });
});

describe("solvencia y decisión", () => {
  it("suma los ingresos de todos los que firman", () => {
    expect(incomeRatio([2300, 2290], 1350)).toBe(3.4);
    expect(incomeRatio([], 1350)).toBeNull();
    expect(incomeRatio([2000], null)).toBeNull();
  });
  it("con ingresos: propone visita o dice que no encaja según el múltiplo", () => {
    expect(decide(ctx({ incomes: [2300, 2290] }), { incomeMultiple: 3 })).toMatchObject({ action: "proponer_visita" });
    expect(decide(ctx({ incomes: [2300] }), { incomeMultiple: 3 })).toMatchObject({ action: "no_encaja", reason: "1,7 × la renta: no llega al mínimo de 3 ×." });
  });
  it("sin ingresos pide documentos; sin inmueble, una persona lo revisa", () => {
    expect(decide(ctx(), { documents: ["DNI", "3 nóminas"] })).toEqual({ action: "pedir_documentos", reason: "Pedir DNI, 3 nóminas." });
    expect(decide(ctx({ asset: null }), {}).action).toBe("revisar");
  });
});

describe("catálogo y reglas", () => {
  it("el agente de interesados es configurable y prudente por defecto", () => {
    expect(CATALOG.find((c) => c.kind === "interesados")?.ready).toBe(true);
    expect(defaultAutonomy()).toMatchObject({ pedir_documentos: "aprobacion", enviar_propietario: "borrador" });
  });
  it("valida las reglas entendidas y descarta lo inválido", () => {
    expect(RulesSchema.safeParse({ incomeMultiple: 3, visitDays: ["lunes", "viernes"] }).success).toBe(true);
    expect(RulesSchema.safeParse({ incomeMultiple: 40 }).success).toBe(false);
    expect(RulesSchema.safeParse({ visitDays: ["festivos"] }).success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { buildFacts, captPolicy, contractEnd, defaultPlan, endingSoon, proposalFollowDue, proposalMessage } from "./captacion-core";
import { actionsFor } from "./agents-core";
import type { ReportSections } from "@/lib/report/types";

const now = new Date("2026-12-10T10:00:00Z");
const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
const sections = (over: Partial<ReportSections> = {}): ReportSections => ({
  edificio: [{ id: "ite", level: "red", title: "ITE desfavorable", detail: "El edificio tiene la ITE desfavorable desde 2024.", source: "Ajuntament de Barcelona" }, { id: "cee", level: "green", title: "Letra D", detail: "Inscrito en 2021.", source: "ICAEN" }],
  riesgos: [{ id: "inunda", level: "amber", title: "Zona inundable", detail: "Periodo de retorno de 500 años.", source: "MITECO" }],
  futuro: [],
  mercado: [{ label: "Valor tasado medio de la vivienda libre", value: "4.120 €/m²", source: "MIVAU", eurM2: 4120, appraisals: 900 }, { label: "Zona de mercado residencial tensionado", value: "Sí", source: "Generalitat" }, { label: "Paro registrado", value: "8 %", source: "SEPE" }],
  ...over,
});

describe("propuesta de captación", () => {
  it("cada dato lleva su fuente y la referencia de valor sale del valor tasado × metros de Catastro", () => {
    const f = buildFacts({ address: "Carrer de Verdi 34", operation: "venta", sections: sections(), docs: [], prop: { ref_catastral: "0941207DF2804A0012QW", built_m2: 78, year_built: 1962 }, today: now });
    expect(f.building.map((b) => b.source)).toEqual(["Catastro", "Catastro", "Catastro", "ICAEN", "Ajuntament de Barcelona"]);
    expect(f.reference).toEqual({ eurM2: 4120, m2: 78, total: 321000, source: "MIVAU", label: "Valor tasado medio de la vivienda libre", bigCity: false });
    expect(f.market.map((m) => m.label)).not.toContain("Paro registrado");
    expect(f.issues[0]).toMatchObject({ level: "red", title: "ITE desfavorable" });
  });
  it("en alquiler no da referencia de venta y sin informe no inventa nada", () => {
    expect(buildFacts({ address: "x", operation: "alquiler", sections: sections(), docs: [], prop: { built_m2: 78 }, today: now }).reference).toBeNull();
    const f = buildFacts({ address: "x", operation: "venta", sections: null, docs: [], today: now });
    expect([f.building, f.market, f.issues, f.reference]).toEqual([[], [], [], null]);
    expect(f.papers.some((p) => p.status === "falta")).toBe(true);
  });
  it("el mensaje lleva el enlace tal cual y el plan cambia con la operación", () => {
    const m = proposalMessage({ owner: "Marc Ribas", agency: "Finques Gràcia", address: "Verdi 34", link: "https://urbalens.com/propuesta/abc", operation: "venta" });
    expect(m).toContain("Hola, Marc:");
    expect(m).toContain("https://urbalens.com/propuesta/abc");
    expect(defaultPlan("alquiler").join(" ")).toMatch(/fianza/);
  });
});

describe("agente de captación", () => {
  const p = captPolicy({});
  it("seguimiento de la propuesta: espera, no insiste de más y para si responde o caduca", () => {
    expect(proposalFollowDue({ createdAt: ago(2), lastFollowAt: null, sent: 0, responded: false, expired: false, now }, p)).toBe(false);
    expect(proposalFollowDue({ createdAt: ago(5), lastFollowAt: null, sent: 0, responded: false, expired: false, now }, p)).toBe(true);
    expect(proposalFollowDue({ createdAt: ago(9), lastFollowAt: ago(1), sent: 1, responded: false, expired: false, now }, p)).toBe(false);
    expect(proposalFollowDue({ createdAt: ago(20), lastFollowAt: ago(10), sent: 2, responded: false, expired: false, now }, p)).toBe(false);
    expect(proposalFollowDue({ createdAt: ago(9), lastFollowAt: null, sent: 0, responded: true, expired: false, now }, p)).toBe(false);
  });
  it("fin de contrato: fecha guardada o inicio + duración, y aviso dentro del margen", () => {
    expect(contractEnd({ end_date: null, start_date: "2022-03-01", data: { duracion_anos: 5 } })).toBe("2027-03-01");
    expect(contractEnd({ end_date: "2027-01-31", start_date: null })).toBe("2027-01-31");
    expect(contractEnd({ end_date: null, start_date: null, data: {} })).toBeNull();
    expect(endingSoon("2027-02-15", 90, now)).toBe(true);
    expect(endingSoon("2027-06-15", 90, now)).toBe(false);
    expect(endingSoon("2026-09-01", 90, now)).toBe(false);
  });
  it("nunca puede enviar solo", () => {
    for (const a of actionsFor("captacion")) expect(a.options).not.toContain("automatico");
  });
});

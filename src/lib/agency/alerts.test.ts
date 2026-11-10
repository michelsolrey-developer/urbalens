import { describe, expect, it } from "vitest";
import { checklist, computeAlerts, docDates, worstLevel, type AgencyDoc } from "./alerts";

const today = new Date("2026-11-03");
const doc = (kind: AgencyDoc["kind"], datos: Record<string, unknown>, created_at = "2026-10-01T00:00:00Z"): AgencyDoc => ({ kind, issued_at: null, expires_at: null, created_at, extracted: { datos } });

describe("Caducidad de documentos", () => {
  it("certificado energético: 10 años, 5 si es G", () => {
    expect(docDates("cee", { fecha: "2020-03-01", letra_consumo: "E" }).expires).toBe("2030-03-01");
    expect(docDates("cee", { fecha: "2020-03-01", letra_consumo: "G" }).expires).toBe("2025-03-01");
  });
  it("cédula 15 años y vigencia explícita prioritaria", () => {
    expect(docDates("cedula", { fecha_emision: "2012-05-10" }).expires).toBe("2027-05-10");
    expect(docDates("cedula", { fecha_emision: "2012-05-10", vigencia_hasta: "2026-01-01" }).expires).toBe("2026-01-01");
  });
  it("nota simple: recomendada de menos de 90 días", () => {
    expect(docDates("nota_simple", { fecha: "2026-01-01" }).freshUntil).toBe("2026-04-01");
  });
});

describe("Alertas del expediente", () => {
  it("venta sin documentos: faltan certificado y cédula (rojo)", () => {
    const a = computeAlerts({ operation: "venta", docs: [] }, today);
    expect(a.filter((x) => x.level === "red").map((x) => x.code)).toEqual(["falta-cee", "falta-cedula"]);
    expect(worstLevel(a, true)).toBe("red");
  });
  it("documentos vigentes y recientes no alertan", () => {
    const docs = [doc("cee", { fecha: "2024-01-01", letra_consumo: "D" }), doc("cedula", { fecha_emision: "2020-01-01" })];
    expect(computeAlerts({ operation: "alquiler", docs: [...docs, doc("nota_simple", { fecha: "2026-10-01" })] }, today)).toEqual([]);
  });
  it("cédula que caduca pronto y nota simple antigua", () => {
    const docs = [doc("cee", { fecha: "2024-01-01" }), doc("cedula", { vigencia_hasta: "2026-12-15" }), doc("nota_simple", { fecha: "2026-01-01" })];
    const codes = computeAlerts({ operation: "alquiler", docs }, today).map((a) => a.code);
    expect(codes).toContain("caduca-cedula");
    expect(codes).toContain("antiguo-nota_simple");
  });
  it("trae las alertas rojas del informe", () => {
    const sections = { edificio: [{ id: "uso", title: "Uso", level: "red", detail: "El Catastro lo registra como «Oficinas».", source: "Catastro" }], riesgos: [], futuro: [], mercado: [] } as never;
    const a = computeAlerts({ operation: "alquiler_temporada", docs: [doc("cee", { fecha: "2025-01-01" }), doc("cedula", { fecha_emision: "2025-01-01" })], report: { sections } }, today);
    expect(a).toEqual([{ level: "red", code: "uso", text: "El Catastro lo registra como «Oficinas»." }]);
  });
  it("lista del expediente", () => {
    const l = checklist("venta", [doc("cee", { fecha: "2015-01-01" })], today);
    expect(l.find((x) => x.kind === "cee")?.status).toBe("caducado");
    expect(l.find((x) => x.kind === "cedula")?.status).toBe("falta");
  });
});

describe("reglas por comunidad", () => {
  const report = (region: string | undefined) => ({ sections: { edificio: [], riesgos: [], futuro: [], mercado: [], zona: { barri: null, district: null, ...(region ? { region } : {}) } } as unknown as import("@/lib/report/types").ReportSections });

  it("la cédula según la comunidad", async () => {
    const { requiredDocs, computeAlerts } = await import("./alerts");
    expect(requiredDocs("venta", "cataluna").find((d) => d.kind === "cedula")?.blocking).toBe(true);
    expect(requiredDocs("venta", "madrid").some((d) => d.kind === "cedula")).toBe(false);
    expect(requiredDocs("alquiler", "canarias").find((d) => d.kind === "cedula")).toMatchObject({ blocking: true, why: expect.stringContaining("Canarias") });
    expect(requiredDocs("venta", "valenciana").find((d) => d.kind === "cedula")?.blocking).toBe(false);
    // Sin informe (comunidad desconocida) o con un informe antiguo: reglas de Cataluña.
    expect(requiredDocs("venta", null).find((d) => d.kind === "cedula")?.blocking).toBe(true);
    const today = new Date("2026-11-10");
    const codes = (r?: string) => computeAlerts({ operation: "venta", docs: [], report: report(r) }, today).map((a) => a.code);
    expect(codes("madrid")).not.toContain("falta-cedula");
    expect(codes(undefined)).toContain("falta-cedula");
  });

  it("la fianza: Incasòl solo en Cataluña", async () => {
    const { contractAlerts } = await import("./alerts");
    const c = [{ kind: "alquiler" as const, status: "validado", start_date: "2026-11-01", end_date: null }];
    const today = new Date("2026-11-10");
    expect(contractAlerts(c, today)[0].text).toContain("Incasòl");
    expect(contractAlerts(c, today, "madrid")[0].text).toContain("Comunidad de Madrid");
  });
});

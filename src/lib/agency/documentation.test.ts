import { describe, expect, it } from "vitest";
import { checklist, computeAlerts, registryEvidence } from "./alerts";
import { adminRequestMessage, docRequests } from "./automations";
import type { ReportSections } from "@/lib/report/types";

const today = new Date("2026-11-04");
const sections = (cee: string, ite: { level: "green" | "amber" | "red"; detail: string }) => ({
  edificio: [
    { id: "cee", title: "Certificado energético", level: "amber", detail: cee, source: "ICAEN" },
    { id: "ite", title: "ITE", level: ite.level, detail: ite.detail, source: "Decret 67/2015" },
  ], riesgos: [], futuro: [], mercado: [],
}) as unknown as ReportSections;

describe("documentación · registros oficiales", () => {
  const s = sections("Letra E (120 kWh/m²·año de energía primaria no renovable), registrado el 2021-03-10. En el edificio: 3 E.", { level: "green", detail: "Edificio de 1995. La primera ITE obligatoria es en 2040." });
  it("el certificado inscrito en el ICAEN cuenta como verificado y la ITE no obligatoria no se pide", () => {
    const r = registryEvidence(s, today);
    expect(r.cee).toMatchObject({ letter: "E", date: "2021-03-10", expires: "2031-03-10", valid: true });
    expect(r.iteNotDue).toBe(true);
    const list = checklist("venta", [], today, s);
    expect(list.find((d) => d.kind === "cee")?.status).toBe("registro");
    expect(list.find((d) => d.kind === "ite")?.status).toBe("no_aplica");
    const alerts = computeAlerts({ operation: "venta", docs: [], report: { sections: s } }, today);
    expect(alerts.some((a) => a.code === "falta-cee")).toBe(false);
    expect(alerts.some((a) => a.code === "falta-ite")).toBe(false);
  });
  it("un certificado G caduca a los 5 años y deja de contar", () => {
    const g = sections("Letra G (400 kWh/m²·año), registrado el 2020-01-01.", { level: "amber", detail: "ITE obligatoria desde 2016. Consta un informe ITE registrado (código ABC12345)." });
    expect(registryEvidence(g, today).cee).toMatchObject({ expires: "2025-01-01", valid: false });
    expect(registryEvidence(g, today).iteCode).toBe("ABC12345");
    expect(computeAlerts({ operation: "venta", docs: [], report: { sections: g } }, today).some((a) => a.code === "falta-cee")).toBe(true);
  });
});

describe("documentación · quién entrega cada documento", () => {
  it("separa lo del propietario y lo del administrador de fincas", () => {
    const r = docRequests("venta", [], today, null);
    expect(r.propietario.map((d) => d.kind)).toEqual(expect.arrayContaining(["cee", "cedula", "nota_simple", "ibi"]));
    expect(r.administrador.map((d) => d.kind)).toEqual(expect.arrayContaining(["deudas", "actas", "ite"]));
    expect(docRequests("alquiler", [], today, null).administrador.map((d) => d.kind)).not.toContain("deudas");
  });
  it("el mensaje al administrador pide el certificado de deudas y lleva el enlace", () => {
    const msg = adminRequestMessage({ agency: "Finques Gràcia", owner: "Laura Puig", address: "Carrer de Verdi 34", items: [{ kind: "deudas", label: "Certificado de deudas" }], link: "https://x/subir/abc" });
    expect(msg).toContain("art. 9.1.e de la Ley de Propiedad Horizontal");
    expect(msg).toContain("https://x/subir/abc");
    expect(msg).toContain("Laura Puig");
  });
});

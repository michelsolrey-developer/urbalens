import { describe, expect, it } from "vitest";
import { clientReportData, clientReportText, feeError, feeFor, feeText, initials, maskTaxId, taxIdError } from "./clients-core";
import type { ReportData } from "./rentals-core";

describe("NIF, NIE y CIF", () => {
  it("acepta documentos válidos y avisa del tipo equivocado", () => {
    expect(taxIdError("persona", "12345678Z")).toBeNull();
    expect(taxIdError("persona", "x1234567l")).toBeNull();
    expect(taxIdError("sociedad", "B-65432109")).not.toBe("El CIF lleva una letra y 8 caracteres, por ejemplo B65432109.");
    expect(taxIdError("sociedad", "A58818501")).toBeNull();
    expect(taxIdError("sociedad", "12345678Z")).toMatch(/CIF/);
    expect(taxIdError("persona", "")).toBeNull();
  });
  it("detecta la letra o el dígito de control equivocados", () => {
    expect(taxIdError("persona", "12345678A")).toMatch(/letra/);
    expect(taxIdError("sociedad", "A58818502")).toMatch(/control/);
    expect(taxIdError("persona", "abc")).toMatch(/8 números/);
  });
  it("enseña a medias el DNI de una persona y entero el CIF", () => {
    expect(maskTaxId("persona", "12345678Z")).toBe("1****78Z");
    expect(maskTaxId("sociedad", "B65432109")).toBe("B65432109");
    expect(initials("Inversiones Verdi SL")).toBe("IV");
    expect(initials("Comunitat de Béns Sala")).toBe("CB");
  });
});

describe("honorarios", () => {
  it("calcula % de lo cobrado y cuota fija por unidad alquilada", () => {
    expect(feeFor("pct", 8, { collected: 9120, rentedUnits: 9 })).toBe(729.6);
    expect(feeFor("fija", 50, { collected: 9120, rentedUnits: 9 })).toBe(450);
    expect(feeFor("ninguno", 8, { collected: 9120, rentedUnits: 9 })).toBe(0);
    expect(feeText("pct", 8.5)).toBe("8,5 % de lo cobrado");
    expect(feeText("fija", 50)).toBe("50 € al mes por unidad alquilada");
  });
  it("valida antes de guardar", () => {
    expect(feeError("pct", 8)).toBeNull();
    expect(feeError("ninguno", null)).toBeNull();
    expect(feeError("pct", 80)).toMatch(/50 %/);
    expect(feeError("fija", "")).toMatch(/valor/);
    expect(feeError("otro", 1)).toMatch(/tipo/);
  });
});

const rep = (o: Partial<ReportData>): ReportData => ({ period: "2026-11-01", address: "Verdi 48 · 1.º 2.ª", tenant: null, rent: 1000, due: 1000, paid: 1000, owedTotal: 0, paidOnTime: true, incidentsOpened: [], incidentsResolved: [], pendingApproval: 0, nextUpdate: null, contractEnd: null, daysToEnd: null, ...o });

describe("informe mensual del cliente", () => {
  it("suma los contratos y redacta por plantilla", () => {
    const d = clientReportData({ period: "2026-11-01", units: 3, feeType: "pct", feeValue: 8, perContract: [
      rep({}), rep({ address: "Torrent de l'Olla 112", due: 1277.5, paid: 0, owedTotal: 1277.5, paidOnTime: false, pendingApproval: 1 }),
      rep({ address: "Sant Joan 58", incidentsResolved: [{ title: "Caldera", cost: 190, payer: "propietario" }], nextUpdate: "2027-01-01" }),
    ] });
    expect(d.due).toBe(3277.5);
    expect(d.paid).toBe(2000);
    expect(d.fee).toBe(160);
    expect(d.rented).toBe(3);
    const t = clientReportText(d, "Finques Gràcia", "Marc Ribas");
    expect(t).toMatch(/^Hola, Marc:/);
    expect(t).toContain("noviembre de 2026");
    expect(t).toContain("Torrent de l'Olla 112: pendiente 1277,50 €");
    expect(t).toContain("Caldera, resuelta (190 €, a cargo del propietario)");
    expect(t).toContain("un presupuesto");
    expect(t).toContain("160 € + IVA");
    expect(t.trim().endsWith("Finques Gràcia")).toBe(true);
  });
  it("dice que no hay incidencias y no habla de honorarios si no hay", () => {
    const t = clientReportText(clientReportData({ period: "2026-11-01", units: 1, feeType: "ninguno", feeValue: null, perContract: [rep({})] }), "Finques Gràcia", null);
    expect(t).toContain("ninguna este mes");
    expect(t).toContain("Todos los inquilinos han pagado");
    expect(t).not.toContain("Honorarios");
  });
});

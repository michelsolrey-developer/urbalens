import { describe, expect, it } from "vitest";
import { applyUpdate, currentRent, fallbackReport, lauTerms, needsOwnerApproval, nextUpdateDate, owed, paymentMonths, reportData, type RentalContract } from "./rentals-core";

const today = new Date("2026-12-10T10:00:00Z");
const c = (o: Partial<RentalContract> = {}): RentalContract => ({ id: "k", asset_id: "a", start_date: "2025-09-01", end_date: null, monthly_rent: 1200, data: { duracion_anos: 1, dia_pago: 5 }, ...o });

describe("plazos y renta", () => {
  it("LAU: 5 años (7 si es persona jurídica) y 3 de prórroga tácita, con su artículo", () => {
    const t = lauTerms(c())!;
    expect([t.pactEnd, t.mandatoryEnd, t.tacitEnd]).toEqual(["2026-09-01", "2030-09-01", "2033-09-01"]);
    expect(t.lines.map((l) => l.source)).toEqual(["LAU, art. 9", "LAU, art. 10"]);
    expect(lauTerms(c({ data: { arrendador_persona_juridica: true, duracion_anos: 1 } }))!.mandatoryEnd).toBe("2032-09-01");
    expect(lauTerms(c({ start_date: null, data: {} }))).toBeNull();
  });
  it("actualización: aniversario siguiente, porcentaje acotado y renta vigente", () => {
    expect(nextUpdateDate(c(), [], today)).toBe("2027-09-01");
    const up = { effective_date: "2026-09-01", old_rent: 1200, new_rent: applyUpdate(1200, 2.2), pct: 2.2, index_name: "irav" };
    expect(up.new_rent).toBe(1226.4);
    expect(currentRent(c(), [up], today)).toBe(1226.4);
    expect(currentRent(c(), [up], new Date("2026-08-01"))).toBe(1200);
    expect(() => applyUpdate(1200, 35)).toThrow();
  });
});

describe("cobros e incidencias", () => {
  it("cada mes con su estado: pagado, parcial, vencido o pendiente", () => {
    const rows = paymentMonths(c({ data: { duracion_anos: 5, dia_pago: 5 } }), [
      { period: "2026-10-01", amount_due: 1200, amount_paid: 1200, paid_at: "2026-10-03" },
      { period: "2026-11-01", amount_due: 1200, amount_paid: 600, paid_at: "2026-11-04" },
    ], [], today);
    expect(rows.slice(0, 3).map((r) => [r.period, r.status])).toEqual([["2026-12-01", "vencido"], ["2026-11-01", "parcial"], ["2026-10-01", "pagado"]]);
    expect(rows).toHaveLength(12);
    expect(owed(rows.slice(0, 3))).toBe(1800);
  });
  it("por encima del umbral pide el visto bueno del propietario", () => {
    expect(needsOwnerApproval(450, 300)).toBe(true);
    expect(needsOwnerApproval(300, 300)).toBe(false);
    expect(needsOwnerApproval(null, 300)).toBe(false);
  });
});

describe("informe mensual", () => {
  it("las cifras salen de los datos, no de la IA", () => {
    const d = reportData({
      period: "2026-11-01", address: "Verdi 34", tenant: "Laura G.", contract: c({ data: { duracion_anos: 5, dia_pago: 5 } }), updates: [],
      payments: [{ period: "2026-11-01", amount_due: 1200, amount_paid: 1200, paid_at: "2026-11-03" }],
      incidents: [{ id: "i", title: "Caldera", status: "aprobacion", urgency: "normal", cost_estimate: 480, cost_final: null, payer: null, created_at: "2026-11-12T09:00:00Z", resolved_at: null }], today,
    });
    expect(d).toMatchObject({ due: 1200, paid: 1200, paidOnTime: true, pendingApproval: 1, incidentsOpened: [{ title: "Caldera", cost: 480 }] });
    const txt = fallbackReport(d, "Finques Gràcia", "Marc Ribas");
    expect(txt).toContain("noviembre de 2026");
    expect(txt).toContain("Caldera");
    expect(txt).toContain("pendiente de aprobar");
  });
});

describe("termEnd", () => {
  it("prorroga año a año cuando el plazo pactado ya pasó", async () => {
    const { termEnd } = await import("./rentals-core");
    const c = { id: "k", asset_id: "a", start_date: "2025-10-01", end_date: null, monthly_rent: 1000, data: { duracion_anos: 1 } };
    expect(termEnd(c, new Date("2026-03-01T12:00:00Z"))).toBe("2026-10-01");
    expect(termEnd(c, new Date("2026-12-07T12:00:00Z"))).toBe("2027-10-01");
    expect(termEnd(c, new Date("2040-01-01T12:00:00Z"))).toBe("2033-10-01");
  });
});

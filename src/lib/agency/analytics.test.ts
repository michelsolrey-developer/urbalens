import { describe, expect, it } from "vitest";
import { aging, aiWork, assetsPerMonth, clientGroup, clientsPerMonth, daysToListing, funnel, lostReasons, monthsBack, readiness, teamStats } from "./analytics-core";

const now = new Date("2026-11-04T10:00:00Z");
const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

describe("monthsBack", () => {
  it("devuelve los últimos meses del más antiguo al actual", () => {
    const m = monthsBack(12, now);
    expect(m).toHaveLength(12);
    expect(m[0]).toEqual({ key: "2025-12", label: "Dic" });
    expect(m[11]).toEqual({ key: "2026-11", label: "Nov" });
  });
});

describe("aging", () => {
  it("reparte solo las oportunidades activas por tiempo en su etapa", () => {
    const r = aging([
      { id: "a", status: "nuevo", stage_changed_at: ago(2), created_at: ago(2) },
      { id: "b", status: "visita", stage_changed_at: ago(20), created_at: ago(90) },
      { id: "c", status: "oferta", stage_changed_at: ago(60), created_at: ago(90) },
      { id: "d", status: "contactado", stage_changed_at: ago(200), created_at: ago(200) },
      { id: "e", status: "ganado", stage_changed_at: ago(1), created_at: ago(10) },
      { id: "f", status: "perdido", stage_changed_at: ago(300), created_at: ago(300) },
    ], now);
    expect(r.rows.map((x) => x.value)).toEqual([1, 1, 1, 1]);
    expect(r.total).toBe(4);
    expect(r.stale).toBe(2);
    expect(r.rows[1].byStage).toEqual({ visita: 1 });
  });
  it("sin fecha de etapa usa la última edición", () => {
    const r = aging([{ id: "a", status: "nuevo", stage_changed_at: null, updated_at: ago(40), created_at: ago(100) }], now);
    expect(r.rows[2].value).toBe(1);
  });
});

describe("clientes por mes", () => {
  it("cada contacto cuenta una vez por su rol principal", () => {
    expect(clientGroup(["comprador", "propietario"])).toBe("propietario");
    expect(clientGroup(["avalista"])).toBe("otro");
    expect(clientGroup(null)).toBe("otro");
    const r = clientsPerMonth([
      { created_at: "2026-11-02T10:00:00Z", roles: ["comprador"] },
      { created_at: "2026-11-03T10:00:00Z", roles: ["propietario", "comprador"] },
      { created_at: "2026-10-31T23:30:00Z", roles: ["inquilino"] }, // ya es 1 de noviembre en Madrid
      { created_at: "2024-01-01T10:00:00Z", roles: ["comprador"] },
    ], monthsBack(3, now));
    expect(r.rows[2].values).toEqual({ comprador: 1, propietario: 1, inquilino: 1, otro: 0 });
    expect(r.total).toBe(3);
  });
});

describe("embudo", () => {
  it("cuenta hasta dónde llegó cada oportunidad, también las perdidas", () => {
    const f = funnel(
      [{ id: "a", status: "ganado" }, { id: "b", status: "perdido" }, { id: "c", status: "contactado" }, { id: "d", status: "nuevo" }],
      [{ lead_id: "b", to_status: "visita" }, { lead_id: "b", to_status: "perdido" }, { lead_id: "x", to_status: "oferta" }],
    );
    expect(f.map((s) => s.value)).toEqual([4, 3, 2, 1, 1]);
    expect(f[0].rate).toBeNull();
    expect(f[1].rate).toBeCloseTo(0.75);
    expect(f[4].rate).toBe(1);
  });
  it("sin oportunidades no da tasas", () => {
    expect(funnel([], []).every((s) => s.value === 0 && (s.rate === null))).toBe(true);
  });
});

describe("motivos de pérdida", () => {
  it("agrupa mayúsculas y agrupa el resto en «Otros motivos»", () => {
    const leads = ["Precio", "precio ", "Zona", "", "A", "B", "C"].map((r) => ({ status: "perdido", lost_reason: r || null }));
    const r = lostReasons([...leads, { status: "ganado", lost_reason: "precio" }], 4);
    expect(r[0]).toEqual({ label: "Precio", value: 2 });
    expect(r).toHaveLength(4);
    expect(r[3]).toEqual({ label: "Otros motivos", value: 3 });
    expect(r.reduce((s, x) => s + x.value, 0)).toBe(7);
  });
});

describe("cartera", () => {
  it("altas por mes por operación y expedientes listos", () => {
    const r = assetsPerMonth([{ created_at: "2026-11-01T12:00:00Z", operation: "alquiler_temporada" }, { created_at: "2026-11-01T12:00:00Z", operation: null }], monthsBack(2, now));
    expect(r.rows[1].values).toEqual({ venta: 1, alquiler: 1 });
    expect(readiness([
      { report_status: "listo", alerts: [] },
      { report_status: "listo", alerts: [{ code: "falta-cee", level: "red" }] },
      { report_status: "generando", alerts: [] },
    ])).toEqual({ listos: 1, faltan: 1, sinInforme: 1 });
  });
  it("mediana de días hasta el anuncio aprobado", () => {
    expect(daysToListing([{ created_at: ago(10), listing_approved: ago(8) }, { created_at: ago(10), listing_approved: ago(4) }, { created_at: ago(3) }])).toEqual({ median: 4, n: 2 });
    expect(daysToListing([]).median).toBeNull();
  });
});

describe("trabajo de la IA y equipo", () => {
  it("estima las horas ahorradas", () => {
    const r = aiWork({ informes: 2, anuncios: 3 });
    expect(r.total).toBe(5);
    expect(r.hours).toBe(3.5); // 90 + 120 minutos
  });
  it("cuenta tareas hechas, vencidas y notas por persona", () => {
    const r = teamStats([
      { created_by: "u1", kind: "visita", actor: "persona", due_at: ago(1), done_at: ago(1) },
      { created_by: "u1", kind: "tarea", actor: "persona", due_at: ago(2), done_at: null },
      { created_by: "u1", kind: "tarea", actor: "persona", due_at: new Date(now.getTime() + 86_400_000).toISOString(), done_at: null },
      { created_by: "u1", kind: "nota", actor: "persona", due_at: null, done_at: ago(1) },
      { created_by: "u1", kind: "sistema", actor: "sistema", due_at: null, done_at: ago(1) },
      { created_by: "u2", kind: "llamada", actor: "persona", due_at: null, done_at: ago(1) },
    ], [{ user_id: "u1", email: "ana@x.es" }, { user_id: "u2", email: "pau@x.es" }], now);
    expect(r[0]).toMatchObject({ id: "u1", hechas: 1, visitas: 1, vencidas: 1, notas: 1 });
    expect(r[1]).toMatchObject({ id: "u2", notas: 1 });
  });
});

import { firstName } from "./analytics-core";
describe("firstName", () => {
  it("saluda con la primera palabra del email, con mayúscula", () => {
    expect(firstName("marta.lopez@finques.es")).toBe("Marta");
    expect(firstName("jo@x.es")).toBe("Jo");
    expect(firstName("123@x.es")).toBe("");
    expect(firstName(null)).toBe("");
  });
});

import { isComplete } from "./analytics-core";
describe("isComplete", () => {
  it("un expediente con algo bloqueante no cuenta como completo", () => {
    expect(isComplete({ report_status: "listo", alerts: [] })).toBe(true);
    expect(isComplete({ report_status: "listo", alerts: [{ code: "caducado-cee", level: "red" }] })).toBe(false);
    expect(isComplete({ report_status: "listo", alerts: [{ code: "falta-nota_simple", level: "amber" }] })).toBe(false);
    expect(isComplete({ report_status: "listo", alerts: [{ code: "ite-informe", level: "amber" }] })).toBe(true);
    expect(isComplete({ report_status: "generando", alerts: [] })).toBe(false);
  });
});

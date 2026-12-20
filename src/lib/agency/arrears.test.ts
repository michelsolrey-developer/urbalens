import { describe, expect, it } from "vitest";
import type { MonthRow } from "./rentals-core";
import { DEFAULT_DAYS, arrearsStats, daysError, debtOf, decide, demandDraft, installmentReminder, installmentToRemind, nextStepDate, parsePromise, planNotYetDue, replyText, splitPlan, talksAboutPaying, tenantReminder, type ArrearsRow, type Plan } from "./arrears-core";

const row = (period: string, due: number, paid: number): MonthRow => ({ period, due, paid, status: paid >= due ? "pagado" : paid > 0 ? "parcial" : "vencido", paidAt: null });
const rows = [row("2026-12-01", 1277.5, 0), row("2026-11-01", 1277.5, 1277.5), row("2026-10-01", 1277.5, 800)];
const open = (o: Partial<ArrearsRow> = {}): ArrearsRow => ({ status: "activo", since: "2026-10-05", step: 0, step_at: null, pending_step: null, promise_date: null, promise_amount: null, paused_until: null, ...o });
const base = { rows, payDay: 5, plan: null, days: DEFAULT_DAYS, auto: true };

describe("deuda", () => {
  it("solo cuenta lo vencido y sin cobrar, de lo más antiguo a lo más reciente", () => {
    const d = debtOf(rows, 5, "2026-12-20");
    expect(d.total).toBe(1755);
    expect(d.months.map((m) => [m.period, m.owed])).toEqual([["2026-10-01", 477.5], ["2026-12-01", 1277.5]]);
    expect([d.since, d.daysLate]).toEqual(["2026-10-05", 76]);
  });
  it("el mes aún no vencido no es deuda", () => {
    expect(debtOf(rows, 5, "2026-12-05").months.map((m) => m.period)).toEqual(["2026-10-01"]);
    expect(debtOf([row("2026-12-01", 1000, 0)], 28, "2026-12-20").total).toBe(0);
  });
});

describe("escalera", () => {
  it("abre el expediente al día siguiente del vencimiento y no antes", () => {
    const r = [row("2026-12-01", 1000, 0)];
    expect(decide({ ...base, rows: r, arrears: null, today: "2026-12-05" })).toBeNull();
    expect(decide({ ...base, rows: r, arrears: null, today: "2026-12-06" })).toEqual({ kind: "abrir", since: "2026-12-05" });
  });
  it("da un paso cada vez, según los días de la agencia", () => {
    const r = [row("2026-12-01", 1000, 0)];
    const a = open({ since: "2026-12-05" });
    expect(decide({ ...base, rows: r, arrears: a, today: "2026-12-06" })).toEqual({ kind: "paso", step: 1, auto: true });
    expect(decide({ ...base, rows: r, arrears: open({ since: "2026-12-05", step: 1, step_at: "2026-12-06" }), today: "2026-12-08" })).toBeNull();
    expect(decide({ ...base, rows: r, arrears: open({ since: "2026-12-05", step: 1, step_at: "2026-12-06" }), today: "2026-12-10" })).toEqual({ kind: "paso", step: 2, auto: true });
    expect(decide({ ...base, rows: r, arrears: open({ step: 1, step_at: "2026-12-10" }), today: "2026-12-10" })).toBeNull(); // un paso al día
  });
  it("el aviso al propietario y al avalista siempre pide aprobación; con recordatorios manuales, todos", () => {
    expect(decide({ ...base, arrears: open({ step: 3, step_at: "2026-12-15" }), today: "2026-12-20" })).toEqual({ kind: "paso", step: 4, auto: false });
    expect(decide({ ...base, auto: false, arrears: open({ since: "2026-12-05" }), rows: [row("2026-12-01", 1000, 0)], today: "2026-12-06" })).toEqual({ kind: "paso", step: 1, auto: false });
    expect(decide({ ...base, arrears: open({ step: 3, pending_step: 4 }), today: "2026-12-20" })).toBeNull();
    expect(decide({ ...base, arrears: open({ step: 4 }), today: "2026-12-30" })).toBeNull();
  });
  it("pausa y promesa paran la escalera; la promesa vencida sin pago se marca incumplida", () => {
    expect(decide({ ...base, arrears: open({ step: 1, paused_until: "2026-12-31" }), today: "2026-12-20" })).toBeNull();
    expect(decide({ ...base, arrears: open({ step: 1, promise_date: "2026-12-22" }), today: "2026-12-22" })).toBeNull();
    expect(decide({ ...base, arrears: open({ step: 1, promise_date: "2026-12-22" }), today: "2026-12-23" })).toEqual({ kind: "promesa_incumplida" });
  });
  it("cierra cuando la deuda llega a cero y reabre si vuelve", () => {
    const paid = [row("2026-12-01", 1000, 1000)];
    expect(decide({ ...base, rows: paid, arrears: open({ step: 2 }), today: "2026-12-20" })).toEqual({ kind: "cerrar", planDone: false });
    expect(decide({ ...base, rows: paid, arrears: open({ status: "cerrado" }), today: "2026-12-20" })).toBeNull();
    expect(decide({ ...base, arrears: open({ status: "cerrado" }), today: "2026-12-20" })).toEqual({ kind: "abrir", since: "2026-10-05" });
  });
  it("con un plan al día no recuerda lo que cubre; si se salta una cuota, lo marca incumplido", () => {
    const plan: Plan = { status: "aceptado", total: 1755, periods: ["2026-10-01", "2026-12-01"], installments: [{ date: "2027-01-05", amount: 585 }, { date: "2027-02-05", amount: 585 }, { date: "2027-03-05", amount: 585 }] };
    expect(planNotYetDue(plan, "2026-12-20")).toBe(1755);
    expect(decide({ ...base, plan, arrears: open({ status: "plan", step: 3 }), today: "2026-12-20" })).toBeNull();
    expect(decide({ ...base, plan, arrears: open({ status: "plan", step: 3 }), today: "2027-01-09" })).toEqual({ kind: "plan_incumplido" });
  });
  it("fecha del siguiente paso para la pantalla", () => {
    expect(nextStepDate(open({ step: 3, step_at: "2026-12-15" }), "2026-12-05", DEFAULT_DAYS, "2026-12-20")).toEqual({ step: 4, date: "2027-01-04" });
    expect(nextStepDate(open({ step: 3, pending_step: 4 }), "2026-12-05", DEFAULT_DAYS, "2026-12-20")).toEqual({ step: 4, date: "2026-12-20" });
    expect(nextStepDate(open({ step: 4 }), "2026-12-05", DEFAULT_DAYS, "2026-12-20")).toBeNull();
  });
});

describe("plan de pagos", () => {
  it("reparte en cuotas mensuales con céntimos exactos", () => {
    expect(splitPlan(1755, 3, "2027-01-05")).toEqual([{ date: "2027-01-05", amount: 585 }, { date: "2027-02-05", amount: 585 }, { date: "2027-03-05", amount: 585 }]);
    const q = splitPlan(1000, 3, "2027-01-31");
    expect(q.map((x) => x.amount)).toEqual([333.33, 333.33, 333.34]);
    expect(q.map((x) => x.date)).toEqual(["2027-01-28", "2027-02-28", "2027-03-28"]);
  });
  it("rechaza planes imposibles", () => {
    expect(() => splitPlan(1000, 1, "2027-01-05")).toThrow();
    expect(() => splitPlan(0, 3, "2027-01-05")).toThrow();
  });
});

describe("promesas escritas en libre", () => {
  const today = "2026-12-20"; // domingo
  it.each([
    ["Te pago el 28", "2026-12-28"],
    ["pago el día 3", "2027-01-03"],
    ["Mañana hago la transferencia", "2026-12-21"],
    ["el viernes te lo ingreso", "2026-12-25"],
    ["Lo abono a final de mes", "2026-12-31"],
    ["os pago el 15 de enero", "2027-01-15"],
    ["hago bizum el 2/1", "2027-01-02"],
  ])("«%s» → %s", (text, date) => expect(parsePromise(text, today)?.date).toBe(date));
  it("lee la cantidad si la dice", () => expect(parsePromise("el 28 pago 600 €", today)).toEqual({ date: "2026-12-28", amount: 600 }));
  it("sin intención de pagar o sin fecha, no hay promesa (lo mira la IA o una persona)", () => {
    expect(parsePromise("el 28 estoy de viaje", today)).toBeNull();
    expect(parsePromise("pagaré cuando cobre", today)).toBeNull();
  });
});

describe("plantillas", () => {
  const debt = debtOf(rows, 5, "2026-12-20");
  const ctx = { tenant: "Elena Torres", owner: "Marc Ribas", where: "Carrer del Torrent de l'Olla 112", agency: "Finques Gràcia", debt, payDay: 5 };
  it("el recordatorio saluda por el nombre, da el desglose y no amenaza", () => {
    const r = tenantReminder(2, ctx);
    expect(r.text).toContain("Hola, Elena:");
    expect(r.text).toContain("- octubre de 2026: 477,50 €");
    expect(r.text).toContain("Total: 1755 €");
    expect(r.text).not.toMatch(/desahucio|demanda|juzgado/i);
  });
  it("el requerimiento cita el artículo de la LEC y deja huecos si falta un dato", () => {
    const d = demandDraft({ ...ctx, landlord: null, city: "Barcelona", today: "2026-12-20" });
    expect(d).toContain("REQUERIMIENTO DE PAGO");
    expect(d).toContain("22.4 de la Ley de Enjuiciamiento Civil");
    expect(d).toContain("[arrendador]");
  });
});

describe("cuotas del plan", () => {
  const p: Plan = { status: "aceptado", total: 1755, periods: [], installments: [{ date: "2027-01-05", amount: 585 }, { date: "2027-02-05", amount: 585 }, { date: "2027-03-05", amount: 585 }] };
  it("recuerda la cuota 3 días antes, una sola vez", () => {
    expect(installmentToRemind(p, "2027-01-01", [])).toBeNull();
    expect(installmentToRemind(p, "2027-01-02", [])).toMatchObject({ n: 1, date: "2027-01-05" });
    expect(installmentToRemind(p, "2027-01-04", ["2027-01-05"])).toBeNull();
    expect(installmentToRemind(p, "2027-02-03", ["2027-01-05"])).toMatchObject({ n: 2 });
    expect(installmentToRemind({ ...p, status: "propuesto" }, "2027-01-04", [])).toBeNull();
  });
  it("el texto dice cuota, importe y fecha", () => {
    const m = installmentReminder({ tenant: "Elena Torres", where: "Torrent de l'Olla 112", agency: "Finques Gràcia" }, { date: "2027-01-05", amount: 585, n: 1 }, 3);
    expect(m.subject).toContain("Cuota 1 de 3");
    expect(m.text).toContain("Hola, Elena:");
    expect(m.text).toContain("585 €");
  });
});

describe("respuestas del inquilino", () => {
  it("quita lo citado y la firma del móvil", () => {
    const t = "Pago el viernes sin falta.\nEnviado desde mi iPhone\n\nEl lun, 14 dic 2026 a las 9:30, Finques <a@b.c> escribió:\n> Recordatorio: renta";
    expect(replyText(t)).toBe("Pago el viernes sin falta.");
    expect(replyText("> solo citado")).toBe("");
  });
  it("detecta si habla de pagar", () => {
    expect(talksAboutPaying("Mañana te hago la transferencia")).toBe(true);
    expect(talksAboutPaying("Gracias, recibido")).toBe(false);
  });
});

describe("ajustes y métricas", () => {
  it("valida los días de la escalera", () => {
    expect(daysError([1, 5, 10, 30])).toBeNull();
    expect(daysError([5, 5, 10, 30])).toMatch(/menor a mayor/);
    expect(daysError([1, 5, 10, 200])).toMatch(/120/);
    expect(daysError([1, 5, 10])).toMatch(/cuatro/);
    expect(daysError([1, 2.5, 10, 30])).toMatch(/enteros/);
  });
  it("calcula cobrado en 30 días, recuperado y mediana", () => {
    const s = arrearsStats([
      { status: "cerrado", opened_at: "2026-11-01T08:00:00Z", closed_at: "2026-11-11T08:00:00Z", recovered: 1000, owed: null },
      { status: "cerrado", opened_at: "2026-10-01T08:00:00Z", closed_at: "2026-11-20T08:00:00Z", recovered: 500, owed: null },
      { status: "cerrado", opened_at: "2026-05-01T08:00:00Z", closed_at: "2026-06-01T08:00:00Z", recovered: 900, owed: null },
      { status: "activo", opened_at: "2026-12-01T08:00:00Z", closed_at: null, recovered: null, owed: 1755 },
    ], "2026-12-20");
    expect(s).toEqual({ open: 1, openDebt: 1755, closed: 2, recovered: 1500, within30: 50, medianDays: 30 });
    expect(arrearsStats([], "2026-12-20")).toMatchObject({ within30: null, medianDays: null });
  });
});

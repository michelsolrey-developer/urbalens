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

import { decideWithDocs, incomesFrom, missingKinds, requiredKinds, DocExtractSchema, type LeadDoc } from "./agents-core";
describe("documentos y solvencia", () => {
  const rules = { documents: ["DNI o NIE", "3 últimas nóminas", "contrato de trabajo"], incomeMultiple: 3 };
  const d = (kind: LeadDoc["kind"], holder: string | null, net: number | null = null): LeadDoc => ({ kind, holder, net_monthly: net });
  it("deduce los tipos que pide la agencia", () => {
    expect(requiredKinds(rules)).toEqual(["dni", "nomina", "contrato"]);
  });
  it("ingreso por persona: media de nóminas, o renta/12 si es autónomo", () => {
    expect(incomesFrom([d("nomina", "Laura Gómez", 2300), d("nomina", "laura gomez", 2280), d("nomina", "Marc Ribas", 2290), d("dni", "Laura Gómez")])).toEqual([2290, 2290]);
    expect(incomesFrom([d("renta", "Ana Pons", 2100)])).toEqual([2100]);
  });
  it("pide lo que falta y, completo, decide con el múltiplo", () => {
    const ctx = { name: "Laura", message: null, source: "Idealista", asset: { title: null, address: "Sant Magí 24", ref: "P-2041", rent: 1350, operation: "alquiler" } };
    expect(decideWithDocs(ctx, rules, [d("nomina", "Laura", 2300)])).toMatchObject({ action: "pedir_documentos", reason: "Ha enviado 1 documento. Falta: DNI/NIE, contrato de trabajo." });
    const full = [d("dni", "Laura"), d("contrato", "Laura"), d("nomina", "Laura", 2300), d("nomina", "Marc", 2290), d("dni", "Marc")];
    expect(decideWithDocs(ctx, rules, full)).toMatchObject({ action: "proponer_visita" });
    expect(decideWithDocs(ctx, rules, [d("dni", "Laura"), d("contrato", "Laura"), d("nomina", "Laura", 2300)])).toMatchObject({ action: "no_encaja" });
  });
  it("un autónomo no necesita nóminas ni contrato", () => {
    expect(missingKinds(["dni", "nomina", "contrato"], [d("dni", "Ana"), d("renta", "Ana", 2100)])).toEqual([]);
  });
  it("valida lo extraído de un documento", () => {
    expect(DocExtractSchema.safeParse({ kind: "nomina", holder: "Laura Gómez", net_monthly: 2300, period: "oct 2026", employer: "Acme SL", contract_type: "indefinido" }).success).toBe(true);
    expect(DocExtractSchema.safeParse({ kind: "factura", holder: null, net_monthly: null, period: null, employer: null, contract_type: null }).success).toBe(false);
  });
});

import { summarizeOutcomes, SuggestionSchema } from "./agents-core";
describe("mejoras propuestas", () => {
  const run = (o: Partial<{ lead_id: string; action: string; decision: string; status: string; draft: string; draft_original: string }>) => ({ lead_id: "l1", action: "pedir_documentos", decision: "Pedir DNI.", status: "enviada", draft: "Hola", draft_original: "Hola", ...o });
  it("resume con cifras lo que ha pasado", () => {
    const s = summarizeOutcomes([
      run({}), run({ lead_id: "l1", decision: "Ha enviado 2 documentos. Falta: vida laboral." }), run({ lead_id: "l2", decision: "Ha enviado 1 documento. Falta: vida laboral, contrato de trabajo." }),
      run({ lead_id: "l3", draft: "Hola Ana, gracias", draft_original: "Hola" }), run({ lead_id: "l4", status: "descartada" }),
    ], [{ id: "l1", status: "visita", created_at: "", stage_changed_at: null }, { id: "l2", status: "nuevo", created_at: "", stage_changed_at: null }]);
    expect(s).toMatchObject({ decided: 5, edited: 1, discarded: 1, askedTwice: 1, advanced: 1, enough: true });
    expect(s.topMissing[0]).toEqual(["vida laboral", 2]);
  });
  it("con pocos datos no propone nada", () => {
    expect(summarizeOutcomes([run({})], []).enough).toBe(false);
  });
  it("valida las propuestas de la IA", () => {
    expect(SuggestionSchema.safeParse([{ title: "Pedir la vida laboral", evidence: "En 6 de 9 casos faltó.", instruction: "Pide también la vida laboral." }]).success).toBe(true);
    expect(SuggestionSchema.safeParse([{ title: "x", evidence: "y", instruction: "z" }]).success).toBe(false);
  });
});

import { effectiveAutonomy, gmailDailyLimit, nextSendTime, wantsNoContact } from "./agents-core";
describe("modo autónomo", () => {
  const mm = (d: Date) => (d.getUTCHours() * 60 + d.getUTCMinutes()); // reloj de prueba: UTC como «Madrid»
  it("todo automático salvo revisar; sin modo autónomo, lo configurado", () => {
    expect(effectiveAutonomy({ autonomous: true, autonomy: { no_encaja: "aprobacion" } }, "no_encaja")).toBe("automatico");
    expect(effectiveAutonomy({ autonomous: true, autonomy: {} }, "revisar")).toBe("aprobacion");
    expect(effectiveAutonomy({ autonomous: false, autonomy: { no_encaja: "borrador" } }, "no_encaja")).toBe("borrador");
  });
  it("respeta el plazo para deshacer y el horario de envío", () => {
    const o = { undoMinutes: 5, from: "09:00", to: "21:00" };
    expect(nextSendTime(new Date("2026-12-07T10:00:00Z"), o, mm).toISOString()).toBe("2026-12-07T10:05:00.000Z");
    expect(nextSendTime(new Date("2026-12-07T07:00:00Z"), o, mm).toISOString()).toBe("2026-12-07T09:00:00.000Z");
    expect(nextSendTime(new Date("2026-12-07T20:58:00Z"), o, mm).toISOString()).toBe("2026-12-08T09:00:00.000Z");
  });
  it("no responde en automático a quien pide no ser contactado", () => {
    expect(wantsNoContact("Por favor, no me escribáis más")).toBe(true);
    expect(wantsNoContact("Quiero darme de baja")).toBe(true);
    expect(wantsNoContact("Somos dos y podríamos entrar en marzo")).toBe(false);
  });
  it("límite de Google con margen", () => {
    expect(gmailDailyLimit("finques@gmail.com")).toBe(450);
    expect(gmailDailyLimit("alquiler@finquesgracia.es")).toBe(1800);
  });
});

import { actionsFor, followPolicy, followUpDue, reminderDue, reminderPolicy, RulesSchema as RS2 } from "./agents-core";
describe("documentación, anuncios y seguimiento", () => {
  const now = new Date("2026-12-10T10:00:00Z");
  const ago = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();
  it("todos se pueden configurar y cada uno tiene sus acciones", () => {
    for (const k of ["documentacion", "anuncios", "seguimiento", "captacion"] as const) {
      expect(CATALOG.find((c) => c.kind === k)?.ready).toBe(true);
      expect(DEFAULT_INSTRUCTIONS[k]).toBeTruthy();
      expect(protectedCriteria(DEFAULT_INSTRUCTIONS[k]!)).toEqual([]);
    }
    expect(defaultAutonomy("documentacion")).toEqual({ recordar_propietario: "aprobacion", recordar_administrador: "aprobacion" });
    expect(actionsFor("anuncios")[0].options).toEqual(["borrador", "automatico"]);
  });
  it("recordatorios: espera los días marcados y no pasa del máximo", () => {
    const p = reminderPolicy({});
    expect(p).toEqual({ every: 3, max: 3 });
    expect(reminderDue({ linkCreatedAt: ago(1), lastReminderAt: null, sent: 0, now }, p)).toBe(false);
    expect(reminderDue({ linkCreatedAt: ago(4), lastReminderAt: null, sent: 0, now }, p)).toBe(true);
    expect(reminderDue({ linkCreatedAt: ago(10), lastReminderAt: ago(2), sent: 1, now }, p)).toBe(false);
    expect(reminderDue({ linkCreatedAt: ago(10), lastReminderAt: ago(3), sent: 2, now }, p)).toBe(true);
    expect(reminderDue({ linkCreatedAt: ago(20), lastReminderAt: ago(5), sent: 3, now }, p)).toBe(false);
    expect(reminderPolicy({ reminderDays: 7, maxReminders: 1 })).toEqual({ every: 7, max: 1 });
  });
  it("seguimiento: retoma tras los días sin respuesta, sin insistir de más", () => {
    const p = followPolicy({});
    expect(p).toEqual({ afterVisitHours: 24, staleDays: 5, max: 2 });
    expect(followUpDue({ lastActivityAt: ago(3), lastFollowUpAt: null, sent: 0, now }, p)).toBe(false);
    expect(followUpDue({ lastActivityAt: ago(6), lastFollowUpAt: null, sent: 0, now }, p)).toBe(true);
    expect(followUpDue({ lastActivityAt: ago(6), lastFollowUpAt: ago(6), sent: 2, now }, p)).toBe(false);
  });
  it("valida las reglas de los nuevos agentes", () => {
    expect(RS2.safeParse({ reminderDays: 3, maxReminders: 3, signature: "Marta · Finques Gràcia" }).success).toBe(true);
    expect(RS2.safeParse({ words: 150, mustMention: ["metro"], avoid: ["ganga"] }).success).toBe(true);
    expect(RS2.safeParse({ staleDays: 0 }).success).toBe(false);
  });
});

describe("margen para deshacer según el riesgo", () => {
  it("riesgo bajo sale al momento, medio usa el de la agencia y alto espera al menos 5 minutos", async () => {
    const { undoMinutes } = await import("./decision-core");
    expect(undoMinutes("bajo")).toBe(0);
    expect(undoMinutes("medio")).toBe(2);
    expect(undoMinutes("alto")).toBe(5);
  });
});

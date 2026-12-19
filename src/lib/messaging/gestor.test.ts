import { describe, expect, it } from "vitest";
import { classify, fromModel, gestorPrompt, plan, TEMPLATES, type Ctx } from "./gestor-core";

const ctx = (o: Partial<Ctx> = {}): Ctx => ({
  agency: "Finques Gràcia", subject: "Fuga de agua en el baño", where: "Carrer de Verdi 34",
  person: { name: "Elena Torres", role: "inquilino" }, answeredBefore: true, order: null, history: [], ...o,
});

describe("Gestor IA · patrones antes que IA", () => {
  it("la cortesía no necesita respuesta", () => {
    for (const t of ["Gracias!", "ok", "Vale, perfecto", "👍", "Muchas gracias, un saludo"]) expect(classify(t, ctx())).toBe("sin_respuesta");
    expect(classify("Gracias, pero sigue saliendo agua por el lavabo", ctx())).toBe("libre");
  });
  it("lo legal, las quejas y los datos de otros van siempre a una persona", () => {
    expect(classify("¿Me devolveréis la fianza si me voy en marzo?", ctx())).toBe("legal");
    expect(classify("Esto es una vergüenza, llevo una semana así", ctx())).toBe("queja");
    expect(classify("Pásame el teléfono del propietario, porfa", ctx())).toBe("datos_personales");
    expect(plan("Quiero rescindir el contrato", ctx())).toMatchObject({ kind: "persona", action: "legal" });
  });
  it("«ya funciona» con un trabajo en marcha cierra con plantilla; sin trabajo, no", () => {
    const o = { status: "hecha", supplier: "Jordi Puig", scheduled: null };
    expect(plan("Ya funciona todo, gracias!", ctx({ order: o }))).toMatchObject({ kind: "plantilla", action: "verificar" });
    expect(classify("Ya funciona", ctx())).toBe("libre");
  });
  it("la cita programada se responde con plantilla y fecha en español", () => {
    const step = plan("¿Cuándo viene el fontanero?", ctx({ order: { status: "programada", supplier: "Jordi Puig", scheduled: "2026-12-21T08:30:00Z" } }));
    expect(step.kind).toBe("plantilla");
    if (step.kind === "plantilla") expect(step.reply).toMatch(/Jordi Puig tiene la visita el .*diciembre/);
  });
  it("el primer aviso sin responder recibe acuse; el resto de texto libre va a la IA", () => {
    expect(plan("Hay agua saliendo del lavabo", ctx({ answeredBefore: false }))).toMatchObject({ kind: "plantilla", action: "responder_plantilla" });
    expect(TEMPLATES.acuse(ctx())).toContain("Hola, Elena.");
    expect(plan("¿Podéis venir por la tarde en vez de por la mañana?", ctx())).toMatchObject({ kind: "ia", action: "responder_libre" });
  });
});

describe("Gestor IA · salida del modelo", () => {
  it("una respuesta normal queda lista, con sus motivos de duda (solo los de la lista)", () => {
    const s = fromModel('Claro: {"tema":"normal","respuesta":"Lo miro y te digo.","dudas":["falta_dato","inventado"]}', ctx());
    expect(s).toMatchObject({ kind: "plantilla", reply: "Lo miro y te digo.", doubts: ["falta_dato"] });
  });
  it("si el modelo ve un tema legal o no se puede leer, lo decide una persona", () => {
    expect(fromModel('{"tema":"legal","respuesta":null,"dudas":[]}', ctx())).toMatchObject({ kind: "persona", action: "legal" });
    expect(fromModel("no sé", ctx())).toMatchObject({ kind: "persona", doubts: ["falta_dato"] });
    expect(fromModel('{"tema":"normal","respuesta":null,"dudas":[]}', ctx())).toMatchObject({ kind: "persona" });
  });
  it("el contexto que ve el modelo no lleva teléfonos ni correos y se recorta", () => {
    const p = gestorPrompt("x".repeat(5000), ctx({ history: Array.from({ length: 30 }, (_, i) => ({ from: "persona" as const, text: `m${i}` })) }));
    expect(p).not.toMatch(/@|\+34/);
    expect(p).toContain("m29");
    expect(p).not.toContain("m10\n");
    expect(p.length).toBeLessThan(3000);
  });
});

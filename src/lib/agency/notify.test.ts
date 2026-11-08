import { describe, expect, it } from "vitest";
import { candidates, daysLeft, isQuietHour, recipients, type Member, type NotifyState, type Prefs } from "./notify-core";

const asset = (id: string, alerts: NotifyState["assets"][number]["alerts"], extra: Partial<NotifyState["assets"][number]> = {}) => ({ id, label: `Carrer de Verdi ${id}`, agent_id: null, alerts, ...extra });
const empty: NotifyState = { assets: [], contracts: [], reviewDocs: [], rejections: [], agenda: [] };

describe("avisos · qué se avisa", () => {
  it("lee los días que quedan", () => {
    expect(daysLeft("Certificado energético caduca el 2026-12-01 (en 12 días).")).toBe(12);
    expect(daysLeft("Nota simple caduca el 2026-11-09 (en 1 día).")).toBe(1);
    expect(daysLeft("Falta la cédula.")).toBeNull();
  });

  it("caducidades a 30 y a 7 días, y caducados; el resto de avisos ámbar no", () => {
    const c = candidates({ ...empty, assets: [asset("a", [
      { level: "amber", code: "caduca-cee", text: "Certificado energético caduca el 2026-12-01 (en 24 días)." },
      { level: "amber", code: "caduca-nota_simple", text: "Nota simple caduca el 2026-11-12 (en 5 días)." },
      { level: "amber", code: "caduca-ite", text: "ITE caduca el 2027-02-01 (en 86 días)." },
      { level: "red", code: "caducado-cedula", text: "Cédula de habitabilidad caducada el 2026-10-01." },
      { level: "amber", code: "falta-ibi", text: "Falta recibo del ibi." },
    ])] });
    expect(c.map((x) => x.key)).toEqual(["cad:a:caduca-cee:30", "cad:a:caduca-nota_simple:7", "cad:a:caducado-cedula:0"]);
    expect(c[1].level).toBe("red");
    expect(c.every((x) => x.kind === "caducidad" && x.href === "/panel/inmuebles/a#documentos")).toBe(true);
  });

  it("bloqueantes, plazos legales, revisiones, rechazos y agenda", () => {
    const c = candidates({
      assets: [asset("a", [{ level: "red", code: "uso", text: "Uso no residencial" }, { level: "amber", code: "fianza-incasol", text: "Deposita la fianza" }], { agent_id: "u2", listing_generated_at: "2026-11-07T10:00:00Z", listing_approved_at: null })],
      contracts: [{ id: "c1", asset_id: "a", kind: "arras", generated_at: "2026-11-07T11:00:00Z" }],
      reviewDocs: [{ id: "d1", asset_id: "a", label: "Nota simple" }],
      rejections: [{ id: "r1", asset_id: "a", body: "Documento rechazado: no es del inmueble", created_by: "u3" }],
      agenda: [{ id: "g1", asset_id: "a", kind: "visita", body: "Con Marta", time: "10:30", created_by: "u2" }],
    });
    const by = Object.fromEntries(c.map((x) => [x.key, x]));
    expect(by["red:a:uso"].kind).toBe("bloqueante");
    expect(by["plazo:a:fianza-incasol"].kind).toBe("plazo");
    expect(by["rev:anuncio:a:2026-11-07T10:00:00Z"].href).toBe("/panel/inmuebles/a#anuncio");
    expect(by["rev:contrato:c1:2026-11-07T11:00:00Z"].body).toBe("Contrato de arras redactado: revísalo y valídalo");
    expect(by["rev:doc:d1"].body).toBe("Nota simple: confirma los datos extraídos");
    expect(by["rej:r1"].ownerId).toBe("u3");
    expect(by["agenda:g1"].body).toBe("Visita a las 10:30 · Con Marta");
    // Un anuncio ya aprobado no se avisa.
    expect(candidates({ ...empty, assets: [asset("b", [], { listing_generated_at: "x", listing_approved_at: "y" })] })).toEqual([]);
  });
});

describe("avisos · a quién le llega", () => {
  const members: Member[] = [{ user_id: "owner", role: "owner" }, { user_id: "u2", role: "agent" }, { user_id: "u3", role: "agent" }];
  const base = { key: "k", kind: "bloqueante" as const, level: "red" as const, title: "t", body: "b", href: "/", assetId: "a" };

  it("por defecto: administración ve todo; cada agente, lo suyo y lo que no tiene agente", () => {
    const none = new Map<string, Prefs>();
    expect(recipients({ ...base, agentId: "u2" }, members, none)).toEqual(["owner", "u2"]);
    expect(recipients({ ...base, agentId: null }, members, none)).toEqual(["owner", "u2", "u3"]);
    // Quien subió el documento rechazado también lo recibe.
    expect(recipients({ ...base, kind: "rechazo", agentId: "u2", ownerId: "u3" }, members, none)).toEqual(["owner", "u2", "u3"]);
    // La agenda, solo a quien la programó (y a quien ve toda la agencia).
    expect(recipients({ ...base, kind: "agenda", agentId: null }, members, none)).toEqual(["owner"]);
  });

  it("respeta el alcance y los tipos elegidos", () => {
    const prefs = new Map<string, Prefs>([["owner", { scope: "mios", kinds: ["bloqueante"] }], ["u3", { scope: "agencia", kinds: ["caducidad"] }]]);
    expect(recipients({ ...base, agentId: "u2" }, members, prefs)).toEqual(["u2"]);
    expect(recipients({ ...base, kind: "caducidad", agentId: "u2" }, members, prefs)).toEqual(["u2", "u3"]);
  });

  it("horas de descanso", () => {
    expect([7, 8, 20, 21, 23, 0].map(isQuietHour)).toEqual([true, false, false, true, true, true]);
  });
});

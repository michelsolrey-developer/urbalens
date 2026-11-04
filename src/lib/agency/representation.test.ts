import { describe, expect, it } from "vitest";
import { powerCovers, powerRequestMessage, registriesFor, representationAlerts } from "./representation-core";

describe("representación · poderes", () => {
  it("IBI y cédula van por Represent@; el Catastro por el REA", () => {
    expect(registriesFor(["ibi", "cedula"])).toEqual(["represent"]);
    expect(registriesFor(["ibi", "catastro"])).toEqual(["represent", "rea"]);
  });
  it("solo un poder verificado, vigente y que incluya el trámite lo cubre", () => {
    const p = { status: "verificado", scopes: ["ibi", "catastro"], expires_at: "2027-01-01" };
    const today = new Date("2026-11-04");
    expect(powerCovers(p, "ibi", today)).toBe(true);
    expect(powerCovers(p, "cedula", today)).toBe(false);
    expect(powerCovers({ ...p, status: "declarado" }, "ibi", today)).toBe(false);
    expect(powerCovers({ ...p, expires_at: "2026-10-01" }, "ibi", today)).toBe(false);
    expect(powerCovers({ ...p, expires_at: null }, "catastro", today)).toBe(true);
  });
  it("el mensaje lleva la razón social, el NIF y el enlace", () => {
    const msg = powerRequestMessage({ agency: "Finques Gràcia", legalName: "Finques Gràcia, S.L.", taxId: "B12345678", owner: "Laura Puig", address: "Carrer de Verdi 34", scopes: ["ibi", "cedula"], link: "https://x/poder/abc" });
    expect(msg).toMatch(/^Hola, Laura:/);
    expect(msg).toContain("Finques Gràcia, S.L. (NIF B12345678)");
    expect(msg).toContain("https://x/poder/abc");
  });
  it("avisa de trámites sin respuesta y poderes que caducan", () => {
    const a = representationAlerts({ powers: [{ status: "verificado", expires_at: "2026-11-20" }], procedures: [{ kind: "ibi", status: "presentado", submitted_at: "2026-10-01T10:00:00Z" }] }, new Date("2026-11-04"));
    expect(a.map((x) => x.code)).toEqual(["tramite-ibi", "poder-caduca"]);
  });
});

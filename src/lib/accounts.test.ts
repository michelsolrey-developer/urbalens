import { describe, expect, it } from "vitest";
import { addToClaimCookie, agencyAccess, landingFor, newAssetsCount, parseClaimCookie, TRIAL_ASSETS } from "./accounts-core";

const now = new Date("2026-11-04T10:00:00Z");

describe("cuentas · prueba de agencia", () => {
  it("la prueba vigente deja escribir con límite de 10 activos y cuenta los días", () => {
    const a = agencyAccess({ plan: "prueba", trial_ends_at: "2026-11-20T10:00:00Z" }, now);
    expect(a).toMatchObject({ writable: true, assetLimit: TRIAL_ASSETS, daysLeft: 16, expired: false });
  });
  it("la prueba caducada pasa a solo lectura", () => {
    expect(agencyAccess({ plan: "prueba", trial_ends_at: "2026-11-01T00:00:00Z" }, now)).toMatchObject({ writable: false, expired: true, daysLeft: 0 });
    expect(agencyAccess({ plan: "prueba", trial_ends_at: null }, now).writable).toBe(false);
  });
  it("las agencias del piloto no tienen límite ni caducidad", () => {
    expect(agencyAccess({ plan: "piloto", trial_ends_at: null }, now)).toMatchObject({ writable: true, assetLimit: null, expired: false });
    expect(agencyAccess({ plan: "growth" }, now).assetLimit).toBe(50);
  });
  it("las referencias del CRM que ya existen no cuentan como nuevas", () => {
    expect(newAssetsCount([{ external_ref: "A1" }, { external_ref: "A2" }, { external_ref: "A2" }, {}], new Set(["A1"]))).toBe(2);
  });
});

describe("cuentas · a dónde va cada tipo", () => {
  it("cada tipo de cuenta acaba en su sitio", () => {
    expect(landingFor("agencia", null)).toBe("/panel");
    expect(landingFor("agencia", "/cuenta")).toBe("/panel");
    expect(landingFor("agencia", "/panel/unirse/x")).toBe("/panel/unirse/x");
    expect(landingFor("particular", "/panel/alta")).toBe("/cuenta?aviso=particular");
    expect(landingFor("particular", "/informe/abc")).toBe("/informe/abc");
    expect(landingFor("particular", "//evil.com")).toBe("/cuenta");
  });
  it("la cookie de informes sin cuenta guarda ids válidos y como mucho 10", () => {
    const id = "11111111-1111-1111-1111-111111111111";
    expect(parseClaimCookie(`${id},nope,<script>`)).toEqual([id]);
    let c: string | undefined;
    for (let i = 0; i < 12; i++) c = addToClaimCookie(c, `00000000-0000-0000-0000-0000000000${String(i).padStart(2, "0")}`);
    expect(parseClaimCookie(c)).toHaveLength(10);
  });
});

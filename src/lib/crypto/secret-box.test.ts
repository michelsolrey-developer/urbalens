import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { open, seal, sign, verify } from "./secret-box";

const KEY = randomBytes(32).toString("base64");

describe("secret-box", () => {
  it("cifra y descifra; cada cifrado es distinto", () => {
    const a = seal("1//token-de-refresco", KEY), b = seal("1//token-de-refresco", KEY);
    expect(a).not.toBe(b);
    expect(a.startsWith("v1.")).toBe(true);
    expect(open(a, KEY)).toBe("1//token-de-refresco");
  });
  it("no descifra con otra clave ni si se manipula", () => {
    const s = seal("secreto", KEY);
    expect(() => open(s, randomBytes(32).toString("base64"))).toThrow();
    const parts = s.split("."); parts[3] = Buffer.from("otro").toString("base64url");
    expect(() => open(parts.join("."), KEY)).toThrow();
  });
  it("exige una clave de 32 bytes", () => {
    expect(() => seal("x", Buffer.from("corta").toString("base64"))).toThrow(/32 bytes/);
  });
  it("firma y verifica el state", () => {
    const mac = sign("agencia|usuario|123", KEY);
    expect(verify("agencia|usuario|123", mac, KEY)).toBe(true);
    expect(verify("agencia|otro|123", mac, KEY)).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { randomBytes } from "node:crypto";
import { googleAuthUrl, makeState, readState } from "./oauth-core";

const KEY = randomBytes(32).toString("base64");

describe("OAuth de Google", () => {
  it("pide acceso sin conexión, consentimiento, leer y enviar (nada de borrar o mover)", () => {
    const u = new URL(googleAuthUrl({ clientId: "id", redirectUri: "https://x/cb", state: "s" }));
    expect(u.searchParams.get("access_type")).toBe("offline");
    expect(u.searchParams.get("prompt")).toBe("consent");
    expect(u.searchParams.get("scope")).toContain("gmail.readonly");
    expect(u.searchParams.get("scope")).toContain("gmail.send");
    expect(u.searchParams.get("scope")).not.toContain("gmail.modify");
    expect(u.searchParams.get("scope")).not.toMatch(/mail\.google\.com/);
  });
  it("el state firmado vuelve con la agencia y el usuario", () => {
    expect(readState(makeState("ag", "u1", KEY), KEY)).toEqual({ agencyId: "ag", userId: "u1" });
  });
  it("rechaza un state caducado, manipulado o vacío", () => {
    expect(readState(makeState("ag", "u1", KEY, Date.now() - 11 * 60_000), KEY)).toBeNull();
    const s = makeState("ag", "u1", KEY);
    expect(readState(Buffer.from("otra|u1|9999999999999").toString("base64url") + "." + s.split(".")[1], KEY)).toBeNull();
    expect(readState(null, KEY)).toBeNull();
  });
});

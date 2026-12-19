import { describe, expect, it } from "vitest";
import { bearerKey } from "./cron-key";

describe("bearerKey", () => {
  const k = "a".repeat(64);
  it("acepta solo una clave hexadecimal de 64 caracteres", () => {
    expect(bearerKey(`Bearer ${k}`)).toBe(k);
    expect(bearerKey(null)).toBeNull();
    expect(bearerKey(k)).toBeNull();
    expect(bearerKey(`Bearer ${k}x`)).toBeNull();
    expect(bearerKey(`Bearer ${"A".repeat(64)}`)).toBeNull();
    expect(bearerKey(`Bearer ${k}\n`)).toBeNull();
  });
});

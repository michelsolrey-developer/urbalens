import { describe, expect, it } from "vitest";
import { afterFailure, backoffMs } from "./queue-core";

describe("cola de trabajos", () => {
  it("reintenta cada vez más tarde, con tope de 6 horas", () => {
    expect([1, 2, 3].map(backoffMs)).toEqual([60_000, 240_000, 960_000]);
    expect(backoffMs(20)).toBe(6 * 3_600_000);
  });
  it("tras el último intento lo da por fallido", () => {
    expect(afterFailure({ attempts: 2, max_attempts: 5 }, 0)).toEqual({ status: "pendiente", run_at: new Date(240_000).toISOString() });
    expect(afterFailure({ attempts: 5, max_attempts: 5 }).status).toBe("fallido");
  });
});

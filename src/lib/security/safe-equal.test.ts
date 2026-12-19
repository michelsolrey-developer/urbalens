import { describe, expect, it } from "vitest";
import { safeEqual } from "./safe-equal";

describe("comparación de secretos", () => {
  it("solo acepta el mismo valor", () => {
    expect(safeEqual("Bearer abc", "Bearer abc")).toBe(true);
    expect(safeEqual("Bearer abd", "Bearer abc")).toBe(false);
    expect(safeEqual("Bearer ab", "Bearer abc")).toBe(false);
  });
  it("vacío o ausente nunca vale", () => {
    expect(safeEqual(null, "x")).toBe(false);
    expect(safeEqual("", "")).toBe(false);
    expect(safeEqual(undefined, undefined)).toBe(false);
  });
});

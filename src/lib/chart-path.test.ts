import { describe, expect, it } from "vitest";
import { monotonePath } from "./chart-path";

/** Todas las coordenadas y del trazado (puntos y puntos de control). */
const ys = (path: string) => [...path.matchAll(/-?[\d.]+,(-?[\d.]+)/g)].map((m) => Number(m[1]));

describe("monotonePath", () => {
  it("no baja de la línea base junto a un pico (altas: 0,0,…,4,0)", () => {
    const base = 204, top = 28;
    const values = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 4, 0];
    const pts = values.map((v, i) => [30 + i * 47, base - (v / 4) * (base - top)] as const);
    const all = ys(monotonePath(pts));
    expect(Math.max(...all)).toBeLessThanOrEqual(base);
    expect(Math.min(...all)).toBeGreaterThanOrEqual(top);
  });
  it("tramos llanos quedan rectos", () => {
    expect(ys(monotonePath([[0, 10], [10, 10], [20, 10]]))).toEqual([10, 10, 10, 10, 10, 10, 10]);
  });
  it("casos pequeños", () => {
    expect(monotonePath([])).toBe("");
    expect(monotonePath([[1, 2]])).toBe("M1,2");
  });
});

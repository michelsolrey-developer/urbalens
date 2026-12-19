import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Los enlaces públicos (sin cuenta) se protegen con un token aleatorio. Dos reglas fijas:
 * 1. Toda ruta que escribe desde un enlace público tiene límite de peticiones.
 * 2. Toda búsqueda por token comprueba el formato antes de ir a la base de datos.
 */
function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

const ROOT = join(process.cwd(), "src");

describe("enlaces públicos", () => {
  it("las rutas que escriben desde un enlace con token tienen límite de peticiones", () => {
    const routes = walk(join(ROOT, "app", "api")).filter((f) => f.includes("[token]") && f.endsWith("route.ts"));
    expect(routes.length).toBeGreaterThan(0);
    const missing = routes.filter((f) => {
      const src = readFileSync(f, "utf8");
      return /export async function (POST|PUT|PATCH|DELETE)\b/.test(src) && !src.includes("limited(");
    });
    expect(missing.map((f) => f.slice(ROOT.length + 1))).toEqual([]);
  });

  it("las acciones de las páginas públicas tienen límite de peticiones", () => {
    const actions = ["visita", "propuesta", "propietario"].map((d) => join(ROOT, "app", d, "actions.ts"));
    const missing = actions.filter((f) => {
      const src = readFileSync(f, "utf8");
      const fns = src.split(/export async function /).slice(1);
      return fns.some((fn) => !fn.includes("limited("));
    });
    expect(missing.map((f) => f.slice(ROOT.length + 1))).toEqual([]);
  });

  it("cada búsqueda por token comprueba el formato antes de consultar", () => {
    const bad: string[] = [];
    for (const f of walk(join(ROOT, "lib"))) {
      const lines = readFileSync(f, "utf8").split("\n");
      lines.forEach((l, i) => {
        if (!/\.eq\("(feed_)?token", token\)/.test(l)) return;
        const before = lines.slice(Math.max(0, i - 4), i + 1).join("\n");
        if (!/\.test\(token\)/.test(before)) bad.push(`${f.slice(ROOT.length + 1)}:${i + 1}`);
      });
    }
    expect(bad).toEqual([]);
  });
});

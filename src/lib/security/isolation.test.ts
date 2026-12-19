import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { unscopedQueries } from "./isolation";
import BASELINE from "./isolation-baseline.json";

const ROOT = path.resolve(import.meta.dirname, "../..");
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = path.join(dir, n);
    if (statSync(p).isDirectory()) return n === "dev" || n === "test" ? [] : files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\.tsx?$/.test(n) ? [p] : [];
  });
}

describe("aislamiento entre agencias", () => {
  it("detecta consultas sin agencia y acepta las que la llevan", () => {
    const src = [
      'db().from("agency_threads").select("id").eq("id", x);',
      'db().from("agency_threads").select("id").eq("agency_id", a).eq("id", x);',
      "// aislado: el id ya se ha comprobado arriba",
      'db().from("agency_messages").select("id").eq("thread_id", t);',
      'forAgency(a).from("agency_leads").select("id");',
      'scoped.from("agency_leads").delete().eq("id", x);',
      'db().from("reports").select("id");',
    ].join("\n");
    expect(unscopedQueries("x.ts", src).map((f) => f.line)).toEqual([1]);
  });

  it("ningún archivo tiene más consultas sin agencia que las ya revisadas (y el código nuevo, ninguna)", () => {
    const base = BASELINE as Record<string, number>;
    const now: Record<string, number> = {};
    for (const f of files(ROOT)) {
      const rel = path.relative(ROOT, f).split(path.sep).join("/");
      const n = unscopedQueries(rel, readFileSync(f, "utf8")).length;
      if (n) now[rel] = n;
    }
    // Para regenerar la lista tras revisar a mano: UL_ISOLATION_BASELINE=1 npx vitest run src/lib/security
    if (process.env.UL_ISOLATION_BASELINE === "1") writeFileSync(path.join(import.meta.dirname, "isolation-baseline.json"), JSON.stringify(Object.fromEntries(Object.entries(now).sort()), null, 2) + "\n");
    const worse = Object.entries(now).filter(([f, n]) => n > (base[f] ?? 0)).map(([f, n]) => `${f}: ${n} (antes ${base[f] ?? 0})`);
    expect(worse, "Filtra por agency_id, usa forAgency(…) o explica con «// aislado: motivo»").toEqual([]);
    const better = Object.entries(base).filter(([f, n]) => (now[f] ?? 0) < n);
    expect(better.map(([f]) => f), "Has quitado consultas sin agencia: baja su número en isolation-baseline.json").toEqual([]);
  });
});

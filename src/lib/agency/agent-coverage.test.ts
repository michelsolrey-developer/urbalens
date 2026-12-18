import { describe, expect, it } from "vitest";
import { ACTIONS } from "./audit-core";
import { INPUTS, WRITE_TOOLS, parseInput, type ToolName } from "./agent-core";
import { AGENT_COVERAGE, COVERED_PREFIXES } from "./agent-coverage";
import { TRADES } from "@/lib/messaging/messaging-core";

describe("el agente cubre las acciones del panel", () => {
  it("cada acción de comunicación triangular tiene herramienta o paso pendiente", () => {
    const keys = Object.keys(ACTIONS).filter((k) => COVERED_PREFIXES.some((p) => k.startsWith(p)));
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) expect(AGENT_COVERAGE, `Falta decidir la herramienta del agente para «${k}»`).toHaveProperty([k]);
  });
  it("las herramientas citadas existen y las de escritura son propuestas", () => {
    for (const v of Object.values(AGENT_COVERAGE)) {
      if (!Array.isArray(v)) continue;
      for (const t of v) { expect(INPUTS).toHaveProperty([t]); expect(WRITE_TOOLS.has(t as ToolName)).toBe(true); }
    }
  });
  it("los oficios del agente son los mismos que los del panel", () => {
    const r = parseInput("proponer_proveedor", { nombre: "Jordi Puig", oficios: Object.keys(TRADES) });
    expect(r.ok).toBe(true);
    expect(parseInput("proponer_proveedor", { nombre: "Jordi Puig", oficios: ["astronauta"] }).ok).toBe(false);
  });
  it("una propuesta de proveedor sin oficio no vale", () => {
    expect(parseInput("proponer_proveedor", { nombre: "Jordi", oficios: [] }).ok).toBe(false);
    expect(parseInput("activar_proveedor", { id: "5a000000-0000-4000-8000-000000000001", estado: "pausado" }).ok).toBe(true);
  });
});

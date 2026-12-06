import { describe, expect, it } from "vitest";
import { codeModeTools, fromCode, toolDefinitions, WRITE_TOOLS } from "./agent-core";

describe("modo código del agente", () => {
  const tools = codeModeTools(toolDefinitions());
  it("añade el ejecutor de código y deja las lecturas llamables desde un guion", () => {
    expect(tools[0]).toEqual({ type: "code_execution_20260120", name: "code_execution" });
    const read = tools.find((t) => t.name === "buscar_contactos") as { allowed_callers: string[] };
    expect(read.allowed_callers).toEqual(["direct", "code_execution_20260120"]);
  });
  it("las propuestas solo se llaman directamente, nunca desde un guion", () => {
    for (const t of tools.slice(1) as { name: string; allowed_callers: string[] }[])
      if (WRITE_TOOLS.has(t.name as never)) expect(t.allowed_callers).toEqual(["direct"]);
  });
  it("distingue la llamada de un guion de la directa", () => {
    expect(fromCode({ caller: { type: "code_execution_20260120" } })).toBe(true);
    expect(fromCode({ caller: { type: "direct" } })).toBe(false);
    expect(fromCode({})).toBe(false);
  });
});

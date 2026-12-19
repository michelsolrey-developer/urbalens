import { describe, expect, it } from "vitest";
import { liveMatch } from "./live-core";

describe("avisos en directo", () => {
  it("acepta cualquier aviso bien formado sin filtros", () => {
    expect(liveMatch({ tipo: "caso", id: "a" })).toBe(true);
  });
  it("filtra por tipo y por elemento", () => {
    expect(liveMatch({ tipo: "archivo", id: "a" }, ["caso"])).toBe(false);
    expect(liveMatch({ tipo: "caso", id: "a" }, ["caso"], "b")).toBe(false);
    expect(liveMatch({ tipo: "caso", id: "b" }, ["caso"], "b")).toBe(true);
  });
  it("ignora avisos mal formados", () => {
    expect(liveMatch(null)).toBe(false);
    expect(liveMatch("caso")).toBe(false);
    expect(liveMatch({ id: "a" })).toBe(false);
  });
});

import { afterEach, describe, expect, it } from "vitest";
import { modelFor, retryOnFull } from "./claude-core";

describe("modelo por tarea", () => {
  afterEach(() => { delete process.env.ANTHROPIC_FAST_MODEL; delete process.env.ANTHROPIC_MODEL; });
  it("rápido usa Haiku y completo Sonnet, cambiables por variables de entorno", () => {
    expect(modelFor("rapido")).toBe("claude-haiku-5-5");
    expect(modelFor()).toBe("claude-sonnet-5-5");
    process.env.ANTHROPIC_FAST_MODEL = "otro-rapido";
    expect(modelFor("rapido")).toBe("otro-rapido");
  });
  it("solo repite con el completo si el rápido da 400 o 404", () => {
    expect(retryOnFull("rapido", { status: 400 })).toBe(true);
    expect(retryOnFull("rapido", { status: 404 })).toBe(true);
    expect(retryOnFull("rapido", { status: 529 })).toBe(false);
    expect(retryOnFull("completo", { status: 400 })).toBe(false);
    expect(retryOnFull(undefined, new Error("x"))).toBe(false);
  });
});

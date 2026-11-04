import { describe, expect, it } from "vitest";
import { aiReadable, categorize, MB, safeName, sizeLimit, validateFile } from "./files-core";
import { canDeleteFile, moveItem, ROOMS } from "./files-core";

describe("archivos · límites y tipos", () => {
  it("50 MB por vídeo (máximo del plan gratuito de Supabase) y 20 MB por el resto", () => {
    expect(sizeLimit("video/mp4")).toBe(50 * MB);
    expect(sizeLimit("application/pdf")).toBe(20 * MB);
    expect(validateFile({ name: "visita.mp4", size: 45 * MB, mime: "video/mp4" })).toBeNull();
    expect(validateFile({ name: "visita.mp4", size: 60 * MB, mime: "video/mp4" })).toMatch(/50 MB/);
    expect(validateFile({ name: "nota.pdf", size: 25 * MB, mime: "application/pdf" })).toMatch(/20 MB/);
    expect(validateFile({ name: "virus.exe", size: 10, mime: "application/octet-stream" })).toMatch(/no se puede subir/);
  });
  it("clasifica por sección y tipo", () => {
    expect(categorize("documentos", "image/jpeg", "nota.jpg")).toBe("documento");
    expect(categorize("multimedia", "image/jpeg", "salon.jpg")).toBe("foto");
    expect(categorize("multimedia", "image/png", "plano-planta-3.png")).toBe("plano");
    expect(categorize("multimedia", "video/quicktime", "tour.mov")).toBe("video");
    expect(categorize("documentos", "video/mp4", "x.mp4")).toBe("video");
  });
  it("la IA lee PDF e imágenes; el nombre queda limpio para el almacén", () => {
    expect(aiReadable("application/pdf")).toBe(true);
    expect(aiReadable("image/heic")).toBe(true);
    expect(aiReadable("application/vnd.openxmlformats-officedocument.wordprocessingml.document")).toBe(false);
    expect(safeName("Nota simple — Verdi 34 (2026).pdf")).toBe("Nota-simple-Verdi-34-2026-.pdf");
  });
});

describe("orden de la galería", () => {
  it("mueve un elemento a otra posición sin perder ninguno", () => {
    expect(moveItem(["a", "b", "c", "d"], 3, 0)).toEqual(["d", "a", "b", "c"]);
    expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
    expect(moveItem(["a", "b"], 1, 9)).toEqual(["a", "b"].slice(0, 1).concat("b"));
    expect(moveItem(["a", "b"], 5, 0)).toEqual(["a", "b"]);
  });
  it("las estancias editables incluyen las que propone la IA", () => {
    expect(ROOMS).toContain("salón");
    expect(ROOMS).toContain("otra");
  });
});

describe("permisos para borrar archivos", () => {
  it("administradores, cualquiera; agentes, solo lo suyo", () => {
    expect(canDeleteFile({ role: "admin", userId: "a" }, { uploaded_by: "b" })).toBe(true);
    expect(canDeleteFile({ role: "owner", userId: "a" }, { uploaded_by: null })).toBe(true);
    expect(canDeleteFile({ role: "agent", userId: "a" }, { uploaded_by: "a" })).toBe(true);
    expect(canDeleteFile({ role: "agent", userId: "a" }, { uploaded_by: "b" })).toBe(false);
    expect(canDeleteFile({ role: "agent", userId: "a" }, { uploaded_by: null })).toBe(false);
  });
});

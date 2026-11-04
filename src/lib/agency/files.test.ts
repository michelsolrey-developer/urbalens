import { describe, expect, it } from "vitest";
import { aiReadable, categorize, MB, safeName, sizeLimit, validateFile } from "./files-core";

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

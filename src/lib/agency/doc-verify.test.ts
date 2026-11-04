import { describe, expect, it } from "vitest";
import { normFloor, parseAddress, parseRejection, rejectionAlerts, rejectionBody, verifyDocument } from "./doc-verify";

const asset = { address: "Carrer de Verdi 34, Barcelona", floor: "3", door: "1", refs: ["0427610DF3802G0007XY"], city: "Barcelona" };
const full = { completo: true, faltan: [] };

describe("¿es el documento de este inmueble?", () => {
  it("acepta el mismo inmueble aunque la dirección esté escrita distinto", () => {
    const v = verifyDocument({ direccion: "C/ Verdi, nº 34, 3º 1ª", municipio: "Barcelona", planta: "3º", puerta: "1ª" }, full, asset);
    expect(v.status).toBe("valido");
    expect(v.matched).toContain("dirección");
  });
  it("acepta por referencia catastral de la misma vivienda", () => {
    expect(verifyDocument({ referencia_catastral: "0427610 DF3802G 0007 XY" }, full, asset).status).toBe("valido");
  });
  it("rechaza otra finca, otra vivienda, otra calle, otro número y otra planta", () => {
    expect(verifyDocument({ referencia_catastral: "9999999DF3802G0001AB" }, full, asset).status).toBe("invalido");
    const otherUnit = verifyDocument({ referencia_catastral: "0427610DF3802G0003QW" }, full, asset);
    expect(otherUnit.status).toBe("invalido");
    expect(otherUnit.reasons[0]).toMatch(/otra vivienda del mismo edificio/);
    expect(verifyDocument({ direccion: "Carrer de Mallorca 401" }, full, asset).reasons[0]).toMatch(/no coincide/);
    expect(verifyDocument({ direccion: "Carrer de Verdi 36" }, full, asset).reasons[0]).toMatch(/número/);
    expect(verifyDocument({ direccion: "Carrer de Verdi 34", planta: "2º" }, full, asset).reasons[0]).toMatch(/otra planta/);
  });
  it("no confunde calles que comparten una palabra", () => {
    const sj = { ...asset, address: "Passeig de Sant Joan 120", floor: null, door: null, refs: [] };
    expect(verifyDocument({ direccion: "Carrer de Joan Miró 120" }, full, sj).status).toBe("invalido");
    expect(verifyDocument({ direccion: "Pg. Sant Joan, 120" }, full, sj).status).toBe("valido");
    expect(verifyDocument({ direccion: "Claris 108" }, full, { ...sj, address: "Carrer de Pau Claris 108" }).status).toBe("valido");
  });
  it("entiende la forma de escribir del Registro", () => {
    const v = verifyDocument({ direccion: "calle Verdi número 34", municipio: "Barcelona", planta: "tercero", puerta: "primera" }, full, asset);
    expect(v.status).toBe("valido");
    expect(verifyDocument({ direccion: "calle Verdi número 34", planta: "tercero", puerta: "segunda" }, full, asset).reasons[0]).toMatch(/otra puerta/);
  });
  it("rechaza otro municipio", () => {
    expect(verifyDocument({ direccion: "Carrer de Verdi 34", municipio: "Sabadell" }, full, asset).status).toBe("invalido");
  });
  it("rechaza un documento incompleto aunque sea del inmueble", () => {
    const v = verifyDocument({ direccion: "Carrer de Verdi 34" }, { completo: false, faltan: ["titularidad", "cargas"] }, asset);
    expect(v.status).toBe("invalido");
    expect(v.reasons.join(" ")).toMatch(/incompleto: falta titularidad, cargas/);
  });
  it("sin nada que comprobar queda dudoso, no válido", () => {
    expect(verifyDocument({}, full, asset).status).toBe("dudoso");
  });
});

describe("normalización", () => {
  it("plantas y direcciones", () => {
    expect(normFloor("Principal")).toBe("pr");
    expect(normFloor("tercera")).toBe("3");
    expect(normFloor("Bajos")).toBe("bj");
    expect(parseAddress("Passeig de Sant Joan 120").words).toEqual(["sant", "joan"]);
    expect(parseAddress("Avinguda Diagonal, 401").number).toBe("401");
  });
});

describe("registro de documentos rechazados", () => {
  it("guarda y vuelve a leer el nombre del archivo y los motivos", () => {
    const body = rejectionBody("Nota simple", ["El documento es de Madrid, no de Barcelona.", "El documento está incompleto."], "IMG_8168.webp");
    expect(body).toBe("Documento rechazado y no guardado (Nota simple · IMG_8168.webp): El documento es de Madrid, no de Barcelona. El documento está incompleto.");
    expect(parseRejection(body)).toEqual({ label: "Nota simple", fileName: "IMG_8168.webp", reasons: "El documento es de Madrid, no de Barcelona. El documento está incompleto." });
    expect(parseRejection("Documento rechazado (Nota simple): motivo.")).toEqual({ label: "Nota simple", fileName: null, reasons: "motivo." });
  });
});

describe("alerta por documento rechazado", () => {
  const labels = { nota_simple: "Nota simple", cedula: "Cédula de habitabilidad" };
  const now = new Date("2026-11-04T12:00:00Z");
  const log = (at: string, label = "Nota simple") => ({ body: rejectionBody(label, ["El documento es de Madrid, no de Barcelona."], "x.pdf"), created_at: at });
  it("crea una alerta ámbar por tipo, sin los motivos (los explica el asistente)", () => {
    const a = rejectionAlerts([log("2026-11-04T10:00:00Z"), log("2026-11-03T10:00:00Z")], [], labels, now);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({ level: "amber", code: "rechazado-nota_simple", doc: "nota_simple" });
    expect(a[0].text).toMatch(/^Nota simple: documento rechazado/);
    expect(a[0].text).not.toMatch(/Madrid/);
  });
  it("desaparece al subir uno válido después, o pasados 30 días", () => {
    expect(rejectionAlerts([log("2026-11-04T10:00:00Z")], [{ kind: "nota_simple", created_at: "2026-11-04T11:00:00Z" }], labels, now)).toHaveLength(0);
    expect(rejectionAlerts([log("2026-11-04T10:00:00Z")], [{ kind: "nota_simple", created_at: "2026-11-01T11:00:00Z" }], labels, now)).toHaveLength(1);
    expect(rejectionAlerts([log("2026-09-01T10:00:00Z")], [], labels, now)).toHaveLength(0);
  });
});

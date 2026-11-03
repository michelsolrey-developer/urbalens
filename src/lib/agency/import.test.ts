import { describe, expect, it } from "vitest";
import { parseCrmCsv, mapHeaders } from "./import";
import { normalizeOperation, slugify } from "./service";

describe("Importación desde el CRM", () => {
  it("reconoce cabeceras en castellano y catalán", () => {
    expect(mapHeaders(["Referència", "Adreça", "Pis", "Porta", "Operació", "Preu", "Superfície", "Ref. cadastral"])).toEqual({
      ref_catastral: "Ref. cadastral", external_ref: "Referència", address: "Adreça", floor: "Pis", door: "Porta", operation: "Operació", price: "Preu", m2: "Superfície",
    });
  });
  it("lee un CSV con punto y coma e importes españoles", () => {
    const csv = "Referencia;Dirección;Planta;Puerta;Operación;Precio;m2\nA-101;Carrer de Verdi 34;3;1;Venta;390.000;75\nA-102;Pau Claris 113;Pral;2;Alquiler;1.450,50;110\n;;;;;;\n";
    const r = parseCrmCsv(csv);
    expect(r.total).toBe(3);
    expect(r.rows).toHaveLength(2);
    expect(r.rows[0]).toMatchObject({ external_ref: "A-101", address: "Carrer de Verdi 34", floor: "3", door: "1", price: 390000, m2: 75 });
    expect(r.rows[1].price).toBe(1450.5);
  });
  it("acepta solo referencia catastral", () => {
    expect(parseCrmCsv("rc,precio\n0427610DF3802G,520000").rows[0]).toMatchObject({ ref_catastral: "0427610DF3802G", price: 520000 });
  });
  it("normaliza la operación", () => {
    expect(normalizeOperation("Lloguer")).toBe("alquiler");
    expect(normalizeOperation("Alquiler de temporada")).toBe("alquiler_temporada");
    expect(normalizeOperation("Compraventa")).toBe("venta");
  });
  it("slug de la agencia", () => {
    expect(slugify("Finques Gràcia & Co.")).toBe("finques-gracia-co");
  });
});

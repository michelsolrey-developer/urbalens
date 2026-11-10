import { describe, expect, it } from "vitest";
import { ceeLetterFrom, docRequestMessage, listingWarnings, missingDocs, normPhone, whatsappLink } from "./automations";
import { parseContactsCsv, parseCrmFeed } from "./import";
import { contractAlerts, type AgencyDoc } from "./alerts";
import { canGenerate, contractChecks, defaultData, missingClauses, pendingMarks, RENTAL_CLAUSES, type Facts, type Party, type RentalData, type DepositData } from "@/lib/contracts/model";

const doc = (kind: AgencyDoc["kind"], datos: Record<string, unknown> = {}, created = "2026-10-01T00:00:00Z"): AgencyDoc => ({ kind, issued_at: null, expires_at: null, created_at: created, extracted: { datos } });

describe("automatizaciones · anuncio", () => {
  it("avisa si falta la letra energética o los metros superan el Catastro", () => {
    const w = listingWarnings({ ceeLetter: null, advertisedM2: 90, catastroM2: 78, price: 300000 });
    expect(w.some((x) => /certificado energético/.test(x))).toBe(true);
    expect(w.some((x) => /90 m²/.test(x))).toBe(true);
    expect(listingWarnings({ ceeLetter: "E", advertisedM2: 78, catastroM2: 78, price: 1 })).toEqual([]);
  });
  it("toma la letra del certificado leído o, si no, del informe", () => {
    expect(ceeLetterFrom([doc("cee", { letra_consumo: "d" })])).toBe("D");
    expect(ceeLetterFrom([], "Certificado energético: letra E, vigente")).toBe("E");
    expect(ceeLetterFrom([])).toBeNull();
  });
});

describe("automatizaciones · pedir documentación", () => {
  it("lista lo que falta para alquilar y prepara el mensaje", () => {
    const items = missingDocs("alquiler", [doc("cee", { fecha: "2025-01-01" })], new Date("2026-11-04"));
    expect(items.map((i) => i.kind)).toEqual(expect.arrayContaining(["cedula", "nota_simple"]));
    expect(items.map((i) => i.kind)).not.toContain("deudas");
    const msg = docRequestMessage({ agency: "Finques Gràcia", owner: "Laura Puig", address: "Carrer de Verdi 34", items });
    expect(msg).toMatch(/^Hola, Laura:/);
    expect(msg).toContain("Cédula de habitabilidad");
  });
  it("prepara el enlace de WhatsApp con prefijo de España", () => {
    expect(whatsappLink("600 11 22 33", "hola")).toBe("https://wa.me/34600112233?text=hola");
    expect(normPhone("+34 600 11 22 33")).toBe("600112233");
  });
});

describe("CRM · importación", () => {
  it("lee contactos con cabeceras en castellano y detecta el papel", () => {
    const r = parseContactsCsv("nombre;apellidos;email;teléfono;tipo;rgpd\nLaura;Puig;laura@x.com;600000000;Propietaria;sí\nX;;;;;\n");
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0]).toMatchObject({ full_name: "Laura Puig", email: "laura@x.com", roles: ["propietario"], marketing_consent: true });
  });
  it("lee un feed Kyero con venta y alquiler", () => {
    const xml = `<root><kyero><feed_version>3</feed_version></kyero>
      <property><id>1</id><ref>A-1024</ref><price>390000</price><price_freq>sale</price_freq><town>Barcelona</town><address>Carrer de Verdi 34</address><surface_area><built>78</built></surface_area></property>
      <property><id>2</id><ref>L-7</ref><price>1450</price><price_freq>month</price_freq><town>Barcelona</town><location_detail>Gràcia</location_detail></property>
    </root>`;
    const rows = parseCrmFeed(xml);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ external_ref: "A-1024", address: "Carrer de Verdi 34, Barcelona", operation: "venta", price: 390000, m2: 78 });
    expect(rows[1]).toMatchObject({ external_ref: "L-7", operation: "alquiler", price: 1450 });
  });
});

const facts: Facts = { address: "Carrer de Verdi 34", ref_catastral: "0427610DF3802G0001AA", built_m2: 78, cee_letter: "E", cedula_ok: true, nota: { date: "2026-10-20", titulares: 1, cargas: [] }, deudas_ok: true, ibi_ok: true, zona_tensionada: true };
const party = (id: string, full = true): Party => ({ contact_id: id, full_name: `P ${id}`, id_doc: full ? "12345678Z" : null, address: full ? "Calle 1" : null, email: null, phone: null });
const parties = new Map([["a", party("a")], ["b", party("b")], ["c", party("c", false)]]);

describe("contratos · comprobaciones del alquiler", () => {
  const base = { ...(defaultData("alquiler", facts, [{ role: "propietario", contact_id: "a" }, { role: "inquilino", contact_id: "b" }]) as RentalData), renta_mensual: 1200, inicio: "2026-12-01", indice_referencia: 1300 };
  it("un alquiler completo se puede redactar", () => {
    expect(canGenerate(contractChecks("alquiler", base, facts, parties))).toBe(true);
  });
  it("bloquea fianza distinta de un mes, garantía de más de dos meses y partes incompletas", () => {
    const checks = contractChecks("alquiler", { ...base, fianza_meses: 2, garantia_adicional_meses: 3, arrendatarios: ["c"] }, facts, parties);
    expect(checks.filter((c) => c.level === "red").map((c) => c.code)).toEqual(expect.arrayContaining(["fianza", "garantia", "parte-c"]));
  });
  it("en zona tensionada, la renta por encima del índice es roja para un gran tenedor", () => {
    const over = { ...base, renta_mensual: 1500 };
    expect(contractChecks("alquiler", over, facts, parties).find((c) => c.code === "indice")?.level).toBe("amber");
    expect(contractChecks("alquiler", { ...over, gran_tenedor: true }, facts, parties).find((c) => c.code === "indice")?.level).toBe("red");
  });
  it("sin cédula ni certificado energético no se redacta", () => {
    expect(canGenerate(contractChecks("alquiler", base, { ...facts, cedula_ok: false }, parties))).toBe(false);
    expect(canGenerate(contractChecks("alquiler", base, { ...facts, cee_letter: null }, parties))).toBe(false);
    // Plantillas de Cataluña: fuera de Cataluña no se redacta (cláusulas del Incasòl y derecho civil catalán).
    expect(canGenerate(contractChecks("alquiler", base, { ...facts, region: "cataluna" }, parties))).toBe(true);
    expect(contractChecks("alquiler", base, { ...facts, region: "madrid" }, parties).find((c) => c.code === "comunidad")?.text).toContain("Comunidad de Madrid");
    expect(canGenerate(contractChecks("alquiler", base, { ...facts, region: "madrid" }, parties))).toBe(false);
  });
});

describe("contratos · comprobaciones de las arras", () => {
  const base = { ...(defaultData("arras", facts, [{ role: "propietario", contact_id: "a" }, { role: "comprador", contact_id: "b" }]) as DepositData), precio: 390000, importe_arras: 39000, fecha_limite_escritura: "2027-02-01" };
  const today = new Date("2026-11-04");
  it("unas arras completas se pueden redactar", () => {
    expect(canGenerate(contractChecks("arras", base, facts, parties, today))).toBe(true);
  });
  it("bloquea casos complejos, embargos, nota antigua y titulares que no firman", () => {
    expect(canGenerate(contractChecks("arras", { ...base, complejidad: { ...base.complejidad, herencia: true } }, facts, parties, today))).toBe(false);
    expect(contractChecks("arras", base, { ...facts, nota: { date: "2026-10-20", titulares: 1, cargas: [{ tipo: "Embargo", importe: 5000, entidad: "AEAT" }] } }, parties, today).some((c) => c.code === "embargo" && c.level === "red")).toBe(true);
    expect(contractChecks("arras", base, { ...facts, nota: { date: "2026-06-01", titulares: 1, cargas: [] } }, parties, today).some((c) => c.code === "nota" && c.level === "red")).toBe(true);
    expect(contractChecks("arras", base, { ...facts, nota: { date: "2026-10-20", titulares: 2, cargas: [] } }, parties, today).some((c) => c.code === "titulares" && c.level === "red")).toBe(true);
  });
});

describe("contratos · control del texto y plazos", () => {
  it("detecta cláusulas obligatorias que faltan y datos pendientes", () => {
    const full = RENTAL_CLAUSES.map((c) => `${c.title}\n${c.text}`).join("\n\n");
    expect(missingClauses("alquiler", full)).toEqual([]);
    expect(missingClauses("alquiler", full.replace("SEXTA. FIANZA Y GARANTÍAS", ""))).toEqual(["SEXTA. FIANZA Y GARANTÍAS"]);
    expect(pendingMarks("Firmado en [PENDIENTE: lugar] el [PENDIENTE: fecha]")).toBe(2);
  });
  it("avisa de la fianza en el Incasòl, la actualización de renta, el fin del alquiler y la escritura", () => {
    const today = new Date("2026-12-10");
    const a = contractAlerts([{ kind: "alquiler", status: "validado", start_date: "2026-12-01", end_date: "2031-12-01" }], today);
    expect(a.map((x) => x.code)).toContain("fianza-incasol");
    const later = contractAlerts([{ kind: "alquiler", status: "firmado", start_date: "2026-12-01", end_date: "2027-12-01" }], new Date("2027-11-15"));
    expect(later.map((x) => x.code)).toEqual(expect.arrayContaining(["actualizar-renta", "fin-alquiler"]));
    expect(contractAlerts([{ kind: "arras", status: "validado", start_date: null, end_date: null, data: { fecha_limite_escritura: "2026-12-20" } }], today).map((x) => x.code)).toEqual(["escritura"]);
  });
});

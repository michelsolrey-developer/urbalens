import { describe, expect, it } from "vitest";
import { attachmentsText, decisionNote, rejectionMessage, dueIso, nextAttachN, resolveFiling, matchedTerms, matches, norm, parseInput, toolDefinitions, toolJson, WRITE_TOOLS } from "./agent-core";

describe("búsqueda de texto", () => {
  it("ignora mayúsculas y acentos", () => {
    expect(norm("Platja de la Barceloneta, ÁTICO")).toBe("platja de la barceloneta, atico");
    expect(matches(["Busca ático cerca de la Platja"], ["playa", "platja"])).toBe(true);
    expect(matches(["Piso en Gràcia"], ["playa", "mar"])).toBe(false);
    expect(matches(["lo que sea"], [])).toBe(true);
    expect(matchedTerms(["Primera línea de mar, Barceloneta"], ["playa", "mar", "Barceloneta"])).toEqual(["mar", "Barceloneta"]);
  });
  it("términos de una letra no cuentan", () => {
    expect(matches(["casa"], ["a"])).toBe(true); // se ignora y no filtra
  });
});

describe("entradas de las herramientas", () => {
  it("valida y rechaza con un mensaje legible", () => {
    expect(parseInput("buscar_oportunidades", { terminos: ["playa"], tipo: "comprador" }).ok).toBe(true);
    const bad = parseInput("ver_contacto", { id: "123" });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.error).toMatch(/id/);
  });
  it("una solicitud lleva un contacto existente o uno nuevo, no los dos", () => {
    const nuevo = { nombre: "Julie Pineda", telefono: "600 000 000" };
    expect(parseInput("registrar_solicitud", { contacto_nuevo: nuevo, nota: "Busca loft" }).ok).toBe(true);
    expect(parseInput("registrar_solicitud", { nota: "x" }).ok).toBe(false);
    expect(parseInput("registrar_solicitud", { contacto_id: "0b0c9c0e-1111-4222-8333-444455556666", contacto_nuevo: nuevo }).ok).toBe(false);
  });
  it("los roles del contacto tienen valor por defecto", () => {
    const r = parseInput("proponer_contacto", { nombre: "Pau" });
    expect(r.ok && r.data.roles).toEqual([]);
  });
});

describe("definiciones para la API", () => {
  it("todas las herramientas con esquema de objeto y sin $schema", () => {
    const t = toolDefinitions();
    expect(t).toHaveLength(37);
    for (const x of t) { expect(x.input_schema.type).toBe("object"); expect("$schema" in x.input_schema).toBe(false); expect(x.description.length).toBeGreaterThan(20); }
    expect(t.filter((x) => WRITE_TOOLS.has(x.name)).every((x) => /confirm/.test(x.description))).toBe(true);
  });
});

describe("utilidades", () => {
  it("fechas de agenda en hora de Madrid (invierno y verano)", () => {
    expect(dueIso("2026-11-20")).toBe("2026-11-20T08:00:00.000Z");
    expect(dueIso("2026-07-20T17:30")).toBe("2026-07-20T15:30:00.000Z");
    expect(dueIso("mañana")).toBeNull();
    expect(dueIso(null)).toBeNull();
  });
  it("recorta resultados enormes avisando al modelo", () => {
    const out = JSON.parse(toolJson({ x: "a".repeat(100) }, 50));
    expect(out.aviso).toMatch(/recortado/);
  });
  it("nota de decisión para el historial", () => {
    const a = { id: "1", type: "proponer_contacto" as const, input: {}, status: "hecha" as const, created_at: "", result: { text: "contacto «Ana» (id x)" } };
    expect(decisionNote(a)).toBe("[Nota del sistema] La persona ha confirmado «crear contacto»: contacto «Ana» (id x).");
    expect(decisionNote({ ...a, status: "descartada" })).toMatch(/descartado/);
  });
});

describe("adjuntos del chat", () => {
  const all = [{ n: 1, name: "salon.jpg", mime: "image/jpeg", size: 2_000_000 }, { n: 2, name: "nota_simple.pdf", mime: "application/pdf", size: 300_000 }];
  it("numera los adjuntos de forma única en la conversación", () => {
    expect(nextAttachN([])).toBe(1);
    expect(nextAttachN([{ attachments: all }, {}])).toBe(3);
  });
  it("lista los adjuntos para el modelo", () => {
    expect(attachmentsText(all)).toContain("Adjunto n.º 2: nota_simple.pdf (application/pdf, 293 KB)");
    expect(attachmentsText([])).toBe("");
  });
  it("completa la propuesta con los nombres y rechaza números que no existen", () => {
    const ok = resolveFiling({ inmueble_id: "x", archivos: [{ n: 1, seccion: "multimedia" }, { n: 2, seccion: "documentos" }, { n: 1, seccion: "multimedia" }] }, all);
    expect(ok.ok && (ok.input.archivos as { nombre: string }[]).map((x) => x.nombre)).toEqual(["salon.jpg", "nota_simple.pdf"]);
    const bad = resolveFiling({ inmueble_id: "x", archivos: [{ n: 7, seccion: "multimedia" }] }, all);
    expect(bad.ok).toBe(false);
  });
  it("la herramienta de archivar es de escritura y valida la sección", () => {
    expect(WRITE_TOOLS.has("archivar_archivos")).toBe(true);
    expect(parseInput("archivar_archivos", { inmueble_id: "00000000-0000-0000-0000-000000000001", archivos: [{ n: 1, seccion: "fotos" }] }).ok).toBe(false);
    expect(parseInput("archivar_archivos", { inmueble_id: "00000000-0000-0000-0000-000000000001", archivos: [{ n: 1, seccion: "multimedia" }] }).ok).toBe(true);
  });
});

describe("documentos rechazados al archivar", () => {
  const a = { id: "x", type: "archivar_archivos" as const, input: {}, status: "hecha" as const, created_at: "", result: { text: "", rejected: [{ name: "nota.pdf", reasons: "El documento está incompleto: falta cargas." }] } };
  it("el asistente explica en el chat qué ha rechazado y por qué", () => {
    const es = rejectionMessage(a, "es")!;
    expect(es).toMatch(/No he archivado este documento/);
    expect(es).toMatch(/\*\*nota\.pdf\*\*: El documento está incompleto: falta cargas\./);
    expect(rejectionMessage(a, "en")).toMatch(/The document is incomplete: missing cargas\./);
    expect(rejectionMessage({ ...a, result: { text: "" } })).toBeNull();
  });
});

describe("gestionar_impago", () => {
  const K = "abcd0000-0000-4000-8000-000000000001";
  it("pide fecha para promesa, pausa y plan, y cuotas para el plan", () => {
    expect(parseInput("gestionar_impago", { contrato_id: K, accion: "promesa" }).ok).toBe(false);
    expect(parseInput("gestionar_impago", { contrato_id: K, accion: "promesa", fecha: "2027-01-04", importe: 477.5 }).ok).toBe(true);
    expect(parseInput("gestionar_impago", { contrato_id: K, accion: "plan", fecha: "2027-01-05" }).ok).toBe(false);
    expect(parseInput("gestionar_impago", { contrato_id: K, accion: "plan", fecha: "2027-01-05", cuotas: 3 }).ok).toBe(true);
    expect(parseInput("gestionar_impago", { contrato_id: K, accion: "plan", fecha: "2027-01-05", cuotas: 13 }).ok).toBe(false);
  });
  it("aprobar, reanudar, anular y requerimiento no necesitan más datos; el id se valida", () => {
    for (const accion of ["aprobar_paso", "reanudar", "anular_plan", "requerimiento"]) expect(parseInput("gestionar_impago", { contrato_id: K, accion }).ok).toBe(true);
    expect(parseInput("gestionar_impago", { contrato_id: "1; drop", accion: "reanudar" }).ok).toBe(false);
  });
});

describe("ajustar_impagos", () => {
  it("acepta cuatro días de menor a mayor y rechaza el resto", () => {
    expect(parseInput("ajustar_impagos", { dia_1: 2, dia_2: 7, dia_3: 15, dia_4: 45, automatico: "no" }).ok).toBe(true);
    expect(parseInput("ajustar_impagos", { dia_1: 5, dia_2: 5, dia_3: 15, dia_4: 45, automatico: "si" }).ok).toBe(false);
    expect(parseInput("ajustar_impagos", { dia_1: 1, dia_2: 5, dia_3: 10, dia_4: 200, automatico: "si" }).ok).toBe(false);
    expect(parseInput("ajustar_impagos", { dia_1: 1, dia_2: 5, dia_3: 10, dia_4: 30 }).ok).toBe(false);
  });
});

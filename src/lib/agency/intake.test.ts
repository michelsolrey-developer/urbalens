import { describe, expect, it } from "vitest";
import { IntakeSchema, assetOperation, bringsProperty, intakePrompt, leadKind, madridAt, visitBody } from "./intake-core";

describe("alta rápida · lo que devuelve la IA", () => {
  it("limpia y valida sin inventar", () => {
    const r = IntakeSchema.parse({
      rol: "propietario", operacion: "venta", nombre: " Marta Puig ", telefono: "600 123 456", email: "", direccion: "Carrer de Verdi 34",
      planta: "3", puerta: "1", precio: "390.000 €", presupuesto: 0, zona: null, cita_fecha: "2026-11-12", cita_hora: "9:30", nota: "Tiene prisa", extra: "x",
    });
    expect(r).toMatchObject({ nombre: "Marta Puig", email: null, precio: 390000, presupuesto: null, cita_hora: "09:30" });
    expect(IntakeSchema.parse({ rol: "inversor", operacion: "permuta", cita_fecha: "jueves" })).toMatchObject({ rol: null, operacion: null, cita_fecha: null, nombre: null });
  });

  it("el prompt lleva la fecha de hoy y el papel elegido", () => {
    expect(intakePrompt("2026-11-09", "lunes", "comprador")).toContain("Hoy es lunes 2026-11-09");
    expect(intakePrompt("2026-11-09", "lunes", "comprador")).toContain("la persona es: comprador");
  });
});

describe("alta rápida · qué se crea", () => {
  it("tipo de oportunidad y operación", () => {
    expect(leadKind("propietario", "alquiler")).toBe("propietario");
    expect(leadKind(null, "alquiler")).toBe("inquilino");
    expect(leadKind("comprador", null)).toBe("comprador");
    expect(leadKind("otro", null)).toBeNull();
    expect(assetOperation({ rol: "propietario", operacion: "alquiler" })).toBe("alquiler");
    expect(assetOperation({ rol: "propietario", operacion: null })).toBe("venta");
  });

  it("solo un propietario trae un inmueble a la cartera", () => {
    expect(bringsProperty({ rol: "propietario", direccion: "Verdi 34" })).toBe(true);
    expect(bringsProperty({ rol: "comprador", direccion: "Verdi 34" })).toBe(false);
    expect(bringsProperty({ rol: "propietario", direccion: null })).toBe(false);
  });

  it("visita: texto y hora de Madrid", () => {
    expect(visitBody({ nombre: "Marta", rol: "propietario", nota: null })).toBe("Visita de captación con Marta");
    // 12 de noviembre: Madrid es UTC+1, así que las 17:00 son las 16:00 UTC.
    expect(madridAt("2026-11-11T23:00:00.000Z", "17:00")).toBe("2026-11-12T16:00:00.000Z");
  });
});

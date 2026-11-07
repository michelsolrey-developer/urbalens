import { describe, expect, it } from "vitest";
import { backofficeEmails, fingerprint, ignorableClientError, isBackofficeEmail, normalizeMessage, sectionOf } from "./core";

describe("backoffice · acceso", () => {
  it("lee la lista de correos y compara sin mayúsculas", () => {
    expect(backofficeEmails(" Yo@Ejemplo.com, otro@x.es ;nada ")).toEqual(["yo@ejemplo.com", "otro@x.es"]);
    expect(isBackofficeEmail("YO@ejemplo.com", "yo@ejemplo.com")).toBe(true);
    expect(isBackofficeEmail("otro@ejemplo.com", "yo@ejemplo.com")).toBe(false);
    expect(isBackofficeEmail("yo@ejemplo.com", undefined)).toBe(false);
    expect(isBackofficeEmail(null, "yo@ejemplo.com")).toBe(false);
  });
});

describe("backoffice · secciones", () => {
  it("quita idioma, parámetros e identificadores", () => {
    expect(sectionOf("/en/panel/inmuebles/1b2c3d4e-1111-2222-3333-444455556666?tab=docs")).toBe("/panel/inmuebles/[id]");
    expect(sectionOf("/panel/inmuebles/1b2c3d4e-1111-2222-3333-444455556666/contratos")).toBe("/panel/inmuebles/[id]/contratos");
    expect(sectionOf("/panel/")).toBe("/panel");
    expect(sectionOf("/panel/leads#x")).toBe("/panel/leads");
    expect(sectionOf("/precios")).toBeNull();
    expect(sectionOf("/panelx")).toBeNull();
  });
});

describe("backoffice · errores", () => {
  it("agrupa el mismo error aunque cambien los datos", () => {
    expect(normalizeMessage("No existe 1b2c3d4e-1111-2222-3333-444455556666 (intento 3)")).toBe("No existe <id> (intento N)");
    const a = fingerprint("servidor", "Fallo al leer 12 filas", "/panel/inmuebles/1b2c3d4e-1111-2222-3333-444455556666");
    const b = fingerprint("servidor", "Fallo al leer 40 filas", "/en/panel/inmuebles/9b2c3d4e-1111-2222-3333-444455556666?x=1");
    expect(a).toBe(b);
    expect(fingerprint("navegador", "Fallo al leer 12 filas", "/panel/inmuebles/x")).not.toBe(a);
  });
  it("descarta ruido del navegador", () => {
    expect(ignorableClientError("ResizeObserver loop completed with undelivered notifications.")).toBe(true);
    expect(ignorableClientError("Script error.")).toBe(true);
    expect(ignorableClientError("x is undefined", "chrome-extension://abc/content.js")).toBe(true);
    expect(ignorableClientError("Cannot read properties of undefined (reading 'map')", "https://urbalens.com/_next/static/chunks/a.js")).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { localize, makeT, stripLang, switchHref } from "./core";

describe("idiomas", () => {
  it("añade /en solo a rutas internas de páginas", () => {
    expect(localize("/precios", "en")).toBe("/en/precios");
    expect(localize("/", "en")).toBe("/en");
    expect(localize("/#agentes", "en")).toBe("/en#agentes");
    expect(localize("/?q=1", "en")).toBe("/en?q=1");
    expect(localize("/particulares#informe", "en")).toBe("/en/particulares#informe");
    expect(localize("/api/panel/buscar", "en")).toBe("/api/panel/buscar");
    expect(localize("/auth/logout", "en")).toBe("/auth/logout");
    expect(localize("/landing/casa.jpg", "en")).toBe("/landing/casa.jpg");
    expect(localize("https://x.com", "en")).toBe("https://x.com");
    expect(localize("mailto:a@b.c", "en")).toBe("mailto:a@b.c");
    expect(localize("/en/panel", "en")).toBe("/en/panel");
    expect(localize("/precios", "es")).toBe("/precios");
  });
  it("quita y cambia el idioma de una ruta", () => {
    expect(stripLang("/en")).toBe("/");
    expect(stripLang("/en/panel/leads")).toBe("/panel/leads");
    expect(stripLang("/entrar")).toBe("/entrar");
    expect(switchHref("/panel", "en")).toBe("/en/panel");
    expect(switchHref("/en/panel", "es")).toBe("/panel");
    expect(makeT("en")("Hola", "Hello")).toBe("Hello");
  });
});

import { tr, trUnit } from "./dict";
describe("diccionario de textos del servidor", () => {
  it("traduce frases conocidas y deja las desconocidas", () => {
    expect(tr("Inmueble no encontrado.", "en")).toBe("Property not found.");
    expect(tr("Inmueble no encontrado.", "es")).toBe("Inmueble no encontrado.");
    expect(tr("Algo nuevo que no está", "en")).toBe("Algo nuevo que no está");
  });
  it("traduce las alertas del expediente con sus datos", () => {
    expect(tr("Falta cédula de habitabilidad. En Cataluña se exige para transmitir la vivienda, salvo excepciones.", "en")).toBe("Missing: habitability certificate. In Catalonia it is required to transfer a home, with some exceptions.");
    expect(tr("Certificado energético caduca el 2026-12-12 (en 38 días).", "en")).toBe("Energy certificate expires on 2026-12-12 (in 38 days).");
    expect(tr("Nota simple de hace más de 90 días: pide uno actualizado antes de la firma.", "en")).toBe("Land registry extract is more than 90 days old: ask for an up-to-date one before the signing.");
  });
  it("traduce las viviendas del Catastro", () => {
    expect(trUnit("Escalera 1 · Planta 3 · Puerta 2", "en")).toBe("Staircase 1 · Floor 3 · Door 2");
    expect(trUnit("Bajos · Puerta 1", "en")).toBe("Ground floor · Door 1");
  });
});

describe("diccionario del panel", () => {
  it("traduce mensajes de acciones, actividad y analítica", () => {
    expect(tr("No se pudo guardar.", "en")).toBe("Couldn't save.");
    expect(tr("Estado: Ganado.", "en")).toBe("Status: Won.");
    expect(tr("Leído: Nota simple (pendiente de revisar: tiene datos sensibles).", "en")).toBe("Read: Land registry extract (awaiting review: contains sensitive data).");
    expect(tr("Multimedia añadida: 3 fotos, 1 vídeo", "en")).toBe("Media added: 3 photos, 1 video");
    expect(tr("Feed leído: 10 inmuebles, 8 dados de alta o actualizados, 2 ya estaban (misma referencia catastral). Generando informes…", "en")).toBe("Feed read: 10 properties, 8 added or updated, 2 were already there (same cadastral reference). Generating reports…");
    expect(tr("≤ 1 semana", "en")).toBe("≤ 1 week");
    expect(tr("No se pudo guardar.", "es")).toBe("No se pudo guardar.");
  });
});

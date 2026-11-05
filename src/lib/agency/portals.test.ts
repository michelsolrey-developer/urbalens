import { describe, expect, it } from "vitest";
import { kyeroFeed, portalMissing, postcodeFrom, suggestType, type PortalAsset } from "./portals-core";

const asset: PortalAsset = {
  id: "11111111-2222-3333-4444-555555555555", external_ref: "A-1024", title: "Ático con terraza", address: "Carrer de Verdi 34, 08012 Barcelona", operation: "venta",
  price: 390000, m2: 75, floor: "3", property_type: "piso", bedrooms: 3, bathrooms: 1, postcode: "08012", features: ["ascensor", "terraza", "desconocida"],
  market_status: "disponible", publish_portals: true, updated_at: "2026-11-04T10:00:00Z",
  listing: { approved_at: "2026-11-04T09:00:00Z", es: { title: "Piso en Gràcia", description: "Luminoso & exterior <con> balcón" }, en: { title: "Flat", description: "Bright" } },
};

describe("portales · datos", () => {
  it("código postal de la dirección", () => {
    expect(postcodeFrom("Carrer de Verdi 34, 08012 Barcelona")).toBe("08012");
    expect(postcodeFrom("Carrer de Verdi 34, 3º 1ª")).toBeNull();
  });
  it("tipo sugerido por planta y uso", () => {
    expect(suggestType("ATICO", "Residencial")).toBe("atico");
    expect(suggestType("3", "Residencial")).toBe("piso");
    expect(suggestType("BJ", "Comercial")).toBe("local");
    expect(suggestType("3", null)).toBeNull();
  });
  it("lo que falta para publicar", () => {
    expect(portalMissing(asset, 5)).toEqual([]);
    const m = portalMissing({ ...asset, listing: null, price: null, bedrooms: null, market_status: "vendido" }, 0);
    expect(m).toEqual(expect.arrayContaining(["Anuncio aprobado", "Precio", "Habitaciones", "Al menos una foto", "Estado comercial: vendido"]));
    // Un local no necesita habitaciones ni baños.
    expect(portalMissing({ ...asset, property_type: "local", bedrooms: null, bathrooms: null }, 1)).toEqual([]);
  });
});

describe("feed Kyero V3", () => {
  const xml = kyeroFeed([{ a: asset, place: { town: "Barcelona", province: "Barcelona", area: "Gràcia", lat: 41.40312, lon: 2.15678, builtM2: 80, energy: "E" }, photos: [{ id: "f1", title: null }, { id: "f2", title: null }], changedAt: "2026-11-04T10:00:00Z" }], { photoUrl: (id) => `https://x.test/foto/${id}`, pageUrl: () => null });
  it("estructura y datos", () => {
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xml).toContain("<kyero><feed_version>3</feed_version></kyero>");
    expect(xml).toContain("<ref>A-1024</ref><price>390000</price><currency>EUR</currency><price_freq>sale</price_freq>");
    expect(xml).toContain("<type>apartment</type>");
    expect(xml).toContain("<date>2026-11-04 10:00:00</date>");
    expect(xml).toContain("<location><latitude>41.403120</latitude><longitude>2.156780</longitude></location>");
    expect(xml).toContain("<surface_area><built>75</built></surface_area>");
    expect(xml).toContain("<energy_rating><consumption>E</consumption></energy_rating>");
  });
  it("escapa el texto, ordena las fotos e ignora características desconocidas", () => {
    expect(xml).toContain("Luminoso &amp; exterior &lt;con&gt; balcón");
    expect(xml).toContain('<image id="1"><url>https://x.test/foto/f1</url></image><image id="2"><url>https://x.test/foto/f2</url></image>');
    expect(xml).toContain("<features><feature>Lift</feature><feature>Terrace</feature></features>");
    expect(xml).not.toContain("desconocida");
  });
  it("alquiler mensual", () => {
    const r = kyeroFeed([{ a: { ...asset, operation: "alquiler", price: 1500 }, place: { town: null, province: null, area: null, lat: null, lon: null, builtM2: null, energy: null }, photos: [], changedAt: "2026-11-04T10:00:00Z" }], { photoUrl: () => "" });
    expect(r).toContain("<price>1500</price><currency>EUR</currency><price_freq>month</price_freq>");
    expect(r).toContain("<town>Barcelona</town>");
  });
});

describe("claves de los portales", () => {
  it("valida lo mínimo de cada portal y descarta lo vacío", async () => {
    const { parseCredentials, maskSecret } = await import("./portals-core");
    expect(parseCredentials("fotocasa", { api_key: "  abc123  ", user: "" })).toEqual({ ok: true, credentials: { api_key: "abc123" } });
    expect(parseCredentials("pisoscom", { user: "agencia", password: "x" }).ok).toBe(true);
    expect(parseCredentials("pisoscom", { user: "agencia" }).ok).toBe(false);
    expect(parseCredentials("kyero", { api_key: "x" }).ok).toBe(false);
    expect(maskSecret("sk_live_1234567890")).toBe("sk_l…7890");
  });
});

describe("portales de cada inmueble", () => {
  it("conectado según el tipo de portal", async () => {
    const { isConnected } = await import("./portals-core");
    expect(isConnected({ portal: "fotocasa", status: "pendiente", hasCredentials: true }, false)).toBe(true);
    expect(isConnected({ portal: "fotocasa", status: "pendiente", hasCredentials: false }, true)).toBe(false);
    expect(isConnected({ portal: "kyero", status: "pendiente", hasCredentials: false }, true)).toBe(true);
    expect(isConnected({ portal: "kyero", status: "pausado", hasCredentials: false }, true)).toBe(false);
  });
  it("sin elección, todos los conectados; con elección, solo los elegidos que estén conectados", async () => {
    const { assetPortals, normalizeChoice } = await import("./portals-core");
    expect(assetPortals(null, ["fotocasa", "kyero"])).toEqual(["fotocasa", "kyero"]);
    expect(assetPortals(["kyero", "pisoscom"], ["fotocasa", "kyero"])).toEqual(["kyero"]);
    expect(normalizeChoice(["kyero", "fotocasa"], ["fotocasa", "kyero"])).toBeNull();
    expect(normalizeChoice(["kyero"], ["fotocasa", "kyero"])).toEqual(["kyero"]);
    expect(normalizeChoice([], [])).toEqual([]);
  });
});

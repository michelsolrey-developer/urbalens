import { describe, expect, it } from "vitest";
import { REGIONS, isBarcelonaCity, placeFromCatastro, placeOf, postcodeIn, provinceCode, regionOf, regionOfSections } from "./region";

describe("comunidad autónoma del inmueble", () => {
  it("por provincia o código postal", () => {
    expect(regionOf("08")).toBe("cataluna");
    expect(regionOf(8)).toBe("cataluna");
    expect(regionOf("28013")).toBe("madrid");
    expect(regionOf("48001")).toBe("pais_vasco");
    expect(regionOf("31")).toBe("navarra");
    expect(regionOf("53")).toBeNull();
    expect(regionOf(null)).toBeNull();
    expect(provinceCode("7")).toBe("07");
  });

  it("código postal dentro de una dirección", () => {
    expect(postcodeIn("Calle Mayor 3, 28013 Madrid")).toBe("28013");
    expect(postcodeIn("Calle Mayor 3, Madrid")).toBeNull();
  });

  it("municipio y provincia del texto del Catastro", () => {
    expect(placeFromCatastro("CL VERDI 34 Es:1 Pl:03 Pt:01 08012 BARCELONA (BARCELONA)")).toEqual({ municipality: "Barcelona", province: "Barcelona" });
    expect(placeFromCatastro("CL MAYOR 3 28801 ALCALA DE HENARES (MADRID)")).toEqual({ municipality: "Alcala de Henares", province: "Madrid" });
    expect(placeFromCatastro("sin paréntesis")).toEqual({ municipality: null, province: null });
  });

  it("reglas: cédula, derecho civil y catastro foral", () => {
    expect(REGIONS.cataluna).toMatchObject({ cedula: "obligatoria", civil: "propio", catastro: "estatal" });
    expect(REGIONS.madrid).toMatchObject({ cedula: "no", civil: "comun", tensionadas: false });
    expect(REGIONS.navarra.catastro).toBe("foral");
    expect(REGIONS.canarias.peninsula).toBe(false);
    expect(isBarcelonaCity(" Barcelona ")).toBe(true);
    expect(isBarcelonaCity("Badalona")).toBe(false);
  });

  it("qué fuentes aplican: Barcelona, resto de Cataluña o fuera", () => {
    expect(placeOf({ region: "cataluna", municipality: "Barcelona", lat: 41.4, lon: 2.16 })).toMatchObject({ cat: true, bcn: true });
    expect(placeOf({ region: "cataluna", municipality: "Girona", lat: 41.98, lon: 2.82 })).toMatchObject({ cat: true, bcn: false });
    expect(placeOf({ region: "madrid", municipality: "Madrid", lat: 40.42, lon: -3.7 })).toMatchObject({ cat: false, bcn: false, name: "Comunidad de Madrid" });
    // Sin provincia del Catastro, la caja de Barcelona evita perder las fuentes de la ciudad.
    expect(placeOf({ region: null, municipality: null, lat: 41.4, lon: 2.16 })).toMatchObject({ region: "cataluna", bcn: true });
    expect(placeOf({ region: null, municipality: null, lat: 40.42, lon: -3.7 })).toMatchObject({ region: null, cat: false });
  });

  it("comunidad de un informe guardado (los antiguos son de Barcelona)", () => {
    expect(regionOfSections({ zona: { region: "madrid" } })).toBe("madrid");
    expect(regionOfSections({ zona: {} })).toBe("cataluna");
    expect(regionOfSections(null)).toBeNull();
  });
});

import { describe, expect, it } from "vitest";
import { FeaturesSchema, mergeFeatures } from "./features-core";

describe("en la visita: características", () => {
  it("solo acepta claves conocidas y números razonables", () => {
    const d = FeaturesSchema.parse({ tipo: "atico", habitaciones: "3", banos: 2, tiene: ["terraza", "jacuzzi", "terraza"], no_tiene: ["ascensor"], nota: "  Para reformar la cocina. " });
    expect(d).toEqual({ tipo: "atico", habitaciones: 3, banos: 2, tiene: ["terraza"], no_tiene: ["ascensor"], nota: "Para reformar la cocina." });
    const bad = FeaturesSchema.parse({ tipo: "castillo", habitaciones: "", banos: 99, tiene: "terraza", no_tiene: null, nota: "" });
    expect(bad).toEqual({ tipo: null, habitaciones: null, banos: null, tiene: [], no_tiene: [], nota: null });
  });

  it("cambia solo lo dicho y enseña cada cambio", () => {
    const cur = { property_type: "piso" as const, bedrooms: 2, bathrooms: null, features: ["ascensor" as const, "balcon" as const] };
    const d = FeaturesSchema.parse({ tipo: "piso", habitaciones: 3, banos: 1, tiene: ["terraza", "balcon"], no_tiene: ["ascensor", "piscina"], nota: null });
    const { next, changes } = mergeFeatures(cur, d);
    expect(next).toEqual({ property_type: "piso", bedrooms: 3, bathrooms: 1, features: ["balcon", "terraza"] });
    expect(changes.map((c) => [c.label, c.from, c.to])).toEqual([["Habitaciones", "2", "3"], ["Baños", null, "1"], ["Ascensor", "Sí", "No"], ["Terraza", null, "Sí"]]);
    expect(mergeFeatures(cur, FeaturesSchema.parse({})).changes).toEqual([]);
  });
});

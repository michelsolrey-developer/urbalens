import "server-only";
import { fetchText, cached, SourceError } from "./http";
import { env } from "@/lib/env";

export type GeocodeResult = { lat: number; lon: number; label: string };

/**
 * Geocodificación con Nominatim (OpenStreetMap). Uso moderado y con identificación,
 * según su política: https://operations.osmfoundation.org/policies/nominatim/
 * Para volumen alto, sustituir por un geocodificador propio o el del ICGC.
 */
export async function geocode(query: string): Promise<GeocodeResult> {
  const q = query.trim();
  const withCity = /barcelona/i.test(q) ? q : `${q}, Barcelona`;
  return cached("geocode:nominatim", withCity.toLowerCase(), 24 * 90, async () => {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=es&limit=1&addressdetails=0&q=${encodeURIComponent(withCity)}`;
    const text = await fetchText("geocoder", url, { headers: { "User-Agent": env.geocoderUserAgent(), "Accept-Language": "es" } });
    const hits = JSON.parse(text) as { lat: string; lon: string; display_name: string }[];
    if (!hits.length) throw new SourceError("geocoder", `No encontramos la dirección «${q}»`);
    return { lat: Number(hits[0].lat), lon: Number(hits[0].lon), label: hits[0].display_name };
  });
}

/** Separa «Carrer de Verdi 34, 3º 1ª» en calle y número por un lado y planta/puerta por otro. */
export function splitFloorDoor(input: string): { street: string; floor?: string; door?: string } {
  // Exige una coma tras el número de la calle: «Carrer de Verdi 34, 3º 1ª»
  const m = input.match(/^(.*?\d+\s*[A-Za-z]?)\s*,\s*(?:piso|planta)?\s*(bajos?|bj|pral|principal|entlo|ent|entresuelo|[àa]tic|[aá]tico|\d{1,2})\s*(?:º|ª|°|r|n|t|o)?\s*[-/ ]?\s*(\d{1,2}|[A-Za-z])?\s*(?:º|ª|°|a)?\s*$/i);
  if (!m) return { street: input.trim() };
  const special: Record<string, string> = { bajo: "00", bajos: "00", bj: "00", pral: "PR", principal: "PR", ent: "EN", entlo: "EN", entresuelo: "EN", àtic: "AT", atic: "AT", atico: "AT", ático: "AT" };
  const f = m[2].toLowerCase();
  const d = m[3];
  return {
    street: m[1].trim(),
    floor: special[f] ?? f.padStart(2, "0"),
    door: d ? (/\d/.test(d) ? d.padStart(2, "0") : d.toUpperCase()) : undefined,
  };
}

import "server-only";
import { fetchText, cached, SourceError } from "./http";
import { env } from "@/lib/env";
import { postcodeIn } from "@/lib/region";

export type GeocodeResult = { lat: number; lon: number; label: string; postcode?: string | null };

/**
 * Geocodificación con Nominatim (OpenStreetMap). Uso moderado y con identificación,
 * según su política: https://operations.osmfoundation.org/policies/nominatim/
 * Para volumen alto, sustituir por un geocodificador propio o el del ICGC.
 */
const STREET_TYPE = /^(?:c\/|c\.|cl\.?|carrer|calle|avinguda|avenida|av\.?|avda\.?|passeig|paseo|pg\.?|pº|plaça|plaza|pl\.?|ronda|rambla|via|travessera|travesía|passatge|pasaje|ptge\.?)\s+(?:(?:de\s+la|de\s+les|de\s+los|dels|del|de|d['’])\s*)?/i;

/** Corrige erratas frecuentes y quita lo que confunde al geocodificador (planta, puerta, código postal). */
export function cleanAddress(q: string): string {
  return q
    .replace(/([a-zà-ü])\1{2,}/gi, "$1$1")                          // «Carrrer» → «Carrer»
    .replace(/\bcar+e+r+\b/gi, "Carrer").replace(/\bcal+e\b/gi, "Calle")
    .replace(/\b0[78]\d{3}\b/g, "")                                   // código postal
    .replace(/,\s*(?:bajos?|bj|pral\.?|principal|entlo\.?|entresuelo|[àa]tic|[aá]tico|local|\d{1,2}\s*[º°ªoa]?(?:\s*[-/]?\s*\d{1,2}\s*[ºª]?|\s*[a-z])?|(?:piso|planta|puerta|porta)\s*\S+)\s*(?=,|$)/gi, "")
    .replace(/,\s*(?:barcelona|bcn)\s*$/i, "")
    .replace(/\s*,\s*,+/g, ",").replace(/\s{2,}/g, " ").replace(/[,\s]+$/, "").trim();
}

/** Variantes que se prueban en orden hasta encontrar la dirección. */
export function addressVariants(query: string): string[] {
  const q = query.trim();
  const clean = cleanAddress(q);
  const noType = clean.replace(STREET_TYPE, "");
  return [...new Set([q, clean, noType].filter((v) => v.length >= 4))];
}

const FLOOR_WORD = /^(?:bajos?|bj|pral\.?|principal|entlo\.?|entresuelo|[àa]tic|[aá]tico|local|(?:piso|planta|puerta|porta|escalera|esc\.?)\b.*)$/i;

/**
 * ¿La dirección dice el municipio? («…, Madrid», «… 28013 …»). Si no lo dice, se busca en Barcelona,
 * como hasta ahora; si lo dice, en toda España.
 */
export function hasLocality(q: string): boolean {
  if (postcodeIn(q)) return true;
  const parts = q.split(",").map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) return false;
  const last = parts[parts.length - 1];
  return /\p{L}{3,}/u.test(last) && !/\d/.test(last) && !FLOOR_WORD.test(last);
}

async function nominatim(q: string): Promise<GeocodeResult | null> {
  const withCity = /barcelona/i.test(q) || hasLocality(q) ? q : `${q}, Barcelona`;
  return cached("geocode:nominatim:v2", withCity.toLowerCase(), 24 * 90, async () => {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=es&limit=1&addressdetails=1&q=${encodeURIComponent(withCity)}`;
    const text = await fetchText("geocoder", url, { headers: { "User-Agent": env.geocoderUserAgent(), "Accept-Language": "es" } });
    const hits = JSON.parse(text) as { lat: string; lon: string; display_name: string; address?: { postcode?: string } }[];
    return hits.length ? { lat: Number(hits[0].lat), lon: Number(hits[0].lon), label: hits[0].display_name, postcode: postcodeIn(hits[0].address?.postcode ?? hits[0].display_name) } : null;
  });
}

export async function geocode(query: string): Promise<GeocodeResult> {
  const variants = addressVariants(query);
  for (let i = 0; i < variants.length; i++) {
    if (i > 0) await new Promise((r) => setTimeout(r, 1100)); // Nominatim: máx. 1 petición por segundo
    const hit = await nominatim(variants[i]);
    if (hit) return hit;
  }
  throw new SourceError("geocoder", `No encontramos la dirección «${query.trim()}»`);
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

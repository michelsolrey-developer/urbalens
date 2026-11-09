/* En la visita: de lo que dicta o escribe el agente a los datos del anuncio (puro: tiene tests). */
import { z } from "zod";
import { FEATURES, PROPERTY_TYPES, type Feature, type PropertyType } from "./portals-core";

const FEATURE_KEYS = Object.keys(FEATURES) as Feature[];
const TYPE_KEYS = Object.keys(PROPERTY_TYPES) as PropertyType[];

const count = (max: number) => z.preprocess((v) => {
  const n = typeof v === "string" ? Number(v.replace(/[^\d]/g, "")) : v;
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max && !(typeof v === "string" && !v.trim()) ? n : null;
}, z.number().nullable());
const keys = z.preprocess((v) => (Array.isArray(v) ? [...new Set(v.filter((x): x is Feature => (FEATURE_KEYS as string[]).includes(x)))] : []), z.array(z.enum(FEATURE_KEYS as [Feature, ...Feature[]])));

/** Lo que devuelve la IA. Solo lo que se dijo: lo demás, null o vacío. */
export const FeaturesSchema = z.object({
  tipo: z.preprocess((v) => ((TYPE_KEYS as string[]).includes(v as string) ? v : null), z.enum(TYPE_KEYS as [PropertyType, ...PropertyType[]]).nullable()),
  habitaciones: count(30),
  banos: count(20),
  tiene: keys,
  no_tiene: keys,
  nota: z.preprocess((v) => (typeof v === "string" && v.trim() ? v.trim().slice(0, 1500) : null), z.string().nullable()),
});
export type FeaturesDraft = z.infer<typeof FeaturesSchema>;

export function featuresPrompt() {
  return `Eres el asistente de una inmobiliaria en España. Un agente está visitando una vivienda y te dicta o escribe lo que ve.
Extrae SOLO lo que aparece en el texto. Si un dato no se dice, usa null (o una lista vacía). No supongas nada.
- tipo: una de estas claves: ${TYPE_KEYS.join(", ")}.
- habitaciones (dormitorios) y banos (baños completos y aseos): números enteros.
- tiene: características que SÍ tiene, solo de esta lista de claves: ${FEATURE_KEYS.map((k) => `${k} (${FEATURES[k].es.toLowerCase()})`).join(", ")}.
- no_tiene: características de esa misma lista que el agente dice que NO tiene («sin ascensor» → "ascensor").
- nota: el resto de observaciones útiles (estado de conservación, reformas, orientación, luz, ruido, lo que hay que arreglar) en frases breves y en tercera persona.
Responde SOLO con un objeto JSON con esta forma exacta:
{"tipo": string|null, "habitaciones": number|null, "banos": number|null, "tiene": string[], "no_tiene": string[], "nota": string|null}`;
}

export type AssetFeatures = { property_type: PropertyType | null; bedrooms: number | null; bathrooms: number | null; features: Feature[] };
export type FeatureChange = { field: string; label: string; from: string | null; to: string };

/**
 * Lo dictado sobre lo que ya hay: solo cambia lo que se ha dicho, y devuelve cada cambio
 * (de → a) para que el agente lo vea marcado antes de guardar.
 */
export function mergeFeatures(cur: AssetFeatures, d: FeaturesDraft, lang: "es" | "en" = "es"): { next: AssetFeatures; changes: FeatureChange[] } {
  const en = lang === "en";
  const yes = en ? "Yes" : "Sí", no = "No";
  const changes: FeatureChange[] = [];
  const next: AssetFeatures = { ...cur, features: [...cur.features] };
  if (d.tipo && d.tipo !== cur.property_type) {
    changes.push({ field: "property_type", label: en ? "Property type" : "Tipo de inmueble", from: cur.property_type ? PROPERTY_TYPES[cur.property_type][lang] : null, to: PROPERTY_TYPES[d.tipo][lang] });
    next.property_type = d.tipo;
  }
  if (d.habitaciones !== null && d.habitaciones !== cur.bedrooms) {
    changes.push({ field: "bedrooms", label: en ? "Bedrooms" : "Habitaciones", from: cur.bedrooms == null ? null : String(cur.bedrooms), to: String(d.habitaciones) });
    next.bedrooms = d.habitaciones;
  }
  if (d.banos !== null && d.banos !== cur.bathrooms) {
    changes.push({ field: "bathrooms", label: en ? "Bathrooms" : "Baños", from: cur.bathrooms == null ? null : String(cur.bathrooms), to: String(d.banos) });
    next.bathrooms = d.banos;
  }
  const had = new Set(cur.features);
  for (const k of FEATURE_KEYS) {
    const on = d.tiene.includes(k), off = d.no_tiene.includes(k) && !on;
    if (on && !had.has(k)) { changes.push({ field: `f:${k}`, label: FEATURES[k][lang], from: null, to: yes }); next.features.push(k); }
    if (off && had.has(k)) { changes.push({ field: `f:${k}`, label: FEATURES[k][lang], from: yes, to: no }); next.features = next.features.filter((x) => x !== k); }
  }
  return { next, changes };
}

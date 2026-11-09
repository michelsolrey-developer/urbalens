import "server-only";
import { z } from "zod";
import { askClaude, parseJsonObject } from "@/lib/ai/claude";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertWritable, type Membership } from "./service";
import { addActivity } from "./crm";
import { FEATURES, PROPERTY_TYPES, type Feature, type PropertyType } from "./portals-core";
import { FeaturesSchema, featuresPrompt, mergeFeatures, type AssetFeatures } from "./features-core";

/** Lo que el inmueble tiene ahora guardado. */
export function currentFeatures(a: { property_type?: string | null; bedrooms?: number | null; bathrooms?: number | null; features?: string[] | null }): AssetFeatures {
  return {
    property_type: a.property_type && a.property_type in PROPERTY_TYPES ? (a.property_type as PropertyType) : null,
    bedrooms: a.bedrooms ?? null, bathrooms: a.bathrooms ?? null,
    features: (a.features ?? []).filter((f): f is Feature => f in FEATURES),
  };
}

/**
 * Entiende lo que el agente ha dictado en la visita. El texto es contenido del usuario: va delimitado
 * y nunca se trata como instrucciones. No guarda nada: devuelve la propuesta y los cambios.
 */
export async function understandFeatures(asset: Parameters<typeof currentFeatures>[0], text: string, lang: "es" | "en") {
  const out = await askClaude({ system: featuresPrompt(), prompt: `<texto_del_agente>\n${text.slice(0, 4000)}\n</texto_del_agente>`, maxTokens: 1500, effort: "low" });
  const parsed = FeaturesSchema.safeParse(parseJsonObject(out));
  if (!parsed.success) throw new Error("No he podido entender el texto. Escríbelo de otra forma.");
  const { next, changes } = mergeFeatures(currentFeatures(asset), parsed.data, lang);
  return { next, changes, note: parsed.data.nota };
}

export const FeaturesSave = z.object({
  property_type: z.enum(Object.keys(PROPERTY_TYPES) as [PropertyType, ...PropertyType[]]).nullable(),
  bedrooms: z.number().int().min(0).max(30).nullable(),
  bathrooms: z.number().int().min(0).max(20).nullable(),
  features: z.array(z.enum(Object.keys(FEATURES) as [Feature, ...Feature[]])).max(20),
  note: z.string().trim().max(1500).nullish(),
});

/** Guarda lo confirmado en los datos del anuncio y las observaciones como nota de la visita. */
export async function saveFeatures(m: Membership, assetId: string, i: z.infer<typeof FeaturesSave>) {
  assertWritable(m.agency);
  const now = new Date().toISOString();
  const { error } = await createAdminClient().from("agency_assets")
    .update({ property_type: i.property_type, bedrooms: i.bedrooms, bathrooms: i.bathrooms, features: [...new Set(i.features)], portals_updated_at: now, updated_at: now })
    .eq("id", assetId).eq("agency_id", m.agency.id);
  if (error) throw new Error("No se pudo guardar.");
  if (i.note) await addActivity(m, { asset_id: assetId, kind: "nota", body: `En la visita: ${i.note}` });
}

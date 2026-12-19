import "server-only";
/** Agente de anuncios: prepara el anuncio de un inmueble con los datos del expediente, las fotos y el estilo de la agencia. */
import { createAdminClient } from "@/lib/supabase/admin";
import { generateListing } from "@/lib/ai/agency-agents";
import { mediaForListing } from "./files";
import { ceeLetterFrom, listingWarnings, type Listing } from "./automations";
import type { AgencyDoc } from "./alerts";
import type { ReportSections } from "@/lib/report/types";
import { getAgent } from "./agents";

/** Preferencias de estilo de la agencia: sus instrucciones, si el agente de anuncios está activo. */
export async function listingPrefs(agencyId: string) {
  const a = await getAgent(agencyId, "anuncios");
  return a.enabled ? a.instructions : null;
}

/**
 * Genera el anuncio. Con `save`, lo guarda en el inmueble (sin aprobar) y lo anota en la actividad;
 * sin `save` (ensayo), solo lo devuelve.
 */
export async function prepareListing(agencyId: string, assetId: string, o: { userId?: string | null; notes?: string | null; save?: boolean; prefs?: string | null; auto?: boolean } = {}) {
  const db = createAdminClient();
  const { data: a } = await db.from("agency_assets").select("id, report_id, operation, price, m2, title, floor, door").eq("id", assetId).eq("agency_id", agencyId).maybeSingle();
  if (!a) throw new Error("Inmueble no encontrado.");
  if (!a.report_id) throw new Error("Espera a que el informe del inmueble esté listo.");
  const [{ data: docs }, { data: rep }, media, prefs] = await Promise.all([
    db.from("agency_documents").select("kind, issued_at, expires_at, created_at, extracted").eq("agency_id", agencyId).eq("asset_id", a.id),
    db.from("reports").select("sections, properties(built_m2)").eq("id", a.report_id).single(),
    mediaForListing(agencyId, a.id),
    o.prefs !== undefined ? Promise.resolve(o.prefs) : listingPrefs(agencyId),
  ]);
  const sections = rep?.sections as ReportSections | undefined;
  const ceeLetter = ceeLetterFrom((docs ?? []) as AgencyDoc[], sections?.edificio?.find((c) => c.id === "cee")?.detail);
  const prop = (Array.isArray(rep?.properties) ? rep?.properties[0] : rep?.properties) as { built_m2: number | null } | null;
  const num = (x: unknown) => (x ? Number(x) : null);
  const out = await generateListing(a.report_id, { media, operation: a.operation, price: num(a.price), m2: num(a.m2), title: a.title, floor: a.floor, door: a.door, ceeLetter, notes: o.notes?.slice(0, 1500) ?? null }, prefs);
  const listing: Listing = { ...out, warnings: listingWarnings({ ceeLetter, advertisedM2: num(a.m2), catastroM2: num(prop?.built_m2), price: num(a.price) }), generated_at: new Date().toISOString(), approved_at: null, approved_by: null };
  if (o.save) {
    await db.from("agency_assets").update({ listing, updated_at: new Date().toISOString() }).eq("agency_id", agencyId).eq("id", a.id);
    await db.from("agency_activities").insert({ agency_id: agencyId, asset_id: a.id, kind: "sistema", actor: "ia", section: "anuncio", done_at: new Date().toISOString(), body: o.auto ? "El agente de anuncios ha preparado el anuncio solo, al ver que el inmueble ya tiene fotos. Revísalo y apruébalo antes de publicarlo." : "El agente de anuncios ha preparado un anuncio nuevo.", created_by: o.userId ?? null });
  }
  return listing;
}

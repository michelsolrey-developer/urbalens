import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { agencyById, assertWritable, type Membership } from "./service";

/**
 * Enlace para que el propietario o el administrador de fincas entreguen documentos sin cuenta.
 * Caduca a los 60 días (se puede renovar) y admite hasta 60 archivos.
 */
export const LINK_DAYS = 60;
export const LINK_MAX_FILES = 60;
export type Audience = "propietario" | "administrador";

export async function activeLinks(agencyId: string, assetId: string) {
  const { data } = await createAdminClient().from("agency_upload_links").select("id, token, audience, expires_at, uploads, last_used_at").eq("agency_id", agencyId).eq("asset_id", assetId).is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false });
  const out: Partial<Record<Audience, { token: string; expires_at: string; uploads: number; last_used_at: string | null }>> = {};
  for (const l of data ?? []) if (!out[l.audience as Audience]) out[l.audience as Audience] = l;
  return out;
}

export async function createLink(m: Membership, assetId: string, audience: Audience, contactId: string | null) {
  assertWritable(m.agency);
  const db = createAdminClient();
  // Un enlace activo por destinatario: el anterior se desactiva.
  await db.from("agency_upload_links").update({ revoked_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("asset_id", assetId).eq("audience", audience).is("revoked_at", null);
  const token = randomBytes(18).toString("base64url");
  const { error } = await db.from("agency_upload_links").insert({ token, agency_id: m.agency.id, asset_id: assetId, audience, contact_id: contactId, expires_at: new Date(Date.now() + LINK_DAYS * 86_400_000).toISOString(), created_by: m.userId });
  if (error) throw new Error(error.message);
  return token;
}

/** Contexto de un enlace válido: agencia, inmueble y una «membresía» en nombre de quien lo creó. */
export async function linkContext(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const db = createAdminClient();
  const { data: link } = await db.from("agency_upload_links").select("id, agency_id, asset_id, audience, contact_id, expires_at, revoked_at, uploads, created_by").eq("token", token).maybeSingle();
  if (!link || link.revoked_at || new Date(link.expires_at) < new Date()) return null;
  const agency = await agencyById(link.agency_id);
  if (!agency) return null;
  const { data: asset } = await db.from("agency_assets").select("id, address, title, ref_catastral, report_id").eq("agency_id", link.agency_id).eq("id", link.asset_id).single();
  if (!asset) return null;
  const m: Membership = { agency, role: "agent", userId: link.created_by as string, email: link.audience === "propietario" ? "el propietario (enlace de subida)" : "el administrador de fincas (enlace de subida)" };
  return { link: link as { id: string; agency_id: string; asset_id: string; audience: Audience; contact_id: string | null; expires_at: string; uploads: number; created_by: string }, agency, asset, m };
}

export async function countUpload(linkId: string, uploads: number) {
  // aislado: el id del enlace viene de linkContext, que ya lo ha validado por su token
  await createAdminClient().from("agency_upload_links").update({ uploads: uploads + 1, last_used_at: new Date().toISOString() }).eq("id", linkId);
}

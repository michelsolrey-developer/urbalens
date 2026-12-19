"use server";
import { requireMember } from "@/lib/agency/audit";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertWritable, getAssetForMember } from "@/lib/agency/service";
import type { Listing } from "@/lib/agency/automations";

/** Aprueba el anuncio preparado por el agente, tal cual, desde la vista general. */
export async function approveListingAction(fd: FormData) {
  const m = await requireMember("anuncio.aprobar", "/panel");
  assertWritable(m.agency);
  const asset = await getAssetForMember(m, String(fd.get("asset") ?? ""));
  const prev = asset?.listing as Listing | null;
  if (!asset || !prev || prev.approved_at) { revalidatePath("/panel"); return; }
  const now = new Date().toISOString();
  const db = createAdminClient();
  await db.from("agency_assets").update({ listing: { ...prev, approved_at: now, approved_by: m.userId }, updated_at: now }).eq("agency_id", m.agency.id).eq("id", asset.id);
  await db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: asset.id, kind: "sistema", actor: "sistema", section: "anuncio", done_at: now, body: `Anuncio aprobado por ${m.email ?? "la agencia"}.`, created_by: m.userId });
  revalidatePath("/panel");
}

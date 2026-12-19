import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberAsset, permit } from "@/lib/agency/api-auth";
import type { Listing } from "@/lib/agency/automations";
import { prepareListing } from "@/lib/agency/listing";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 120;

/** Agente de anuncios: genera (o regenera) el anuncio en ES/CA/EN con la ficha técnica. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberAsset(ctx, "inmueble.anuncio");
  if (r.error) return r.error;
  const lim = await limited("writer", r.m.agency.id);
  if (lim) return lim;
  if (!r.asset.report_id) return NextResponse.json({ error: "Espera a que el informe del inmueble esté listo." }, { status: 409 });
  const { notes } = (await req.json().catch(() => ({}))) as { notes?: string };
  try {
    const listing = await prepareListing(r.m.agency.id, r.asset.id, { userId: r.m.userId, notes: notes ?? null, save: true });
    return NextResponse.json({ listing });
  } catch (e) {
    console.error("listing", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido generar el anuncio." }, { status: 502 });
  }
}

const Lang = z.object({ title: z.string().trim().min(3).max(120), description: z.string().trim().min(20).max(6000) });
const Save = z.object({ es: Lang, ca: Lang, en: Lang, approve: z.boolean().default(false) });

/** Guarda los cambios de la agencia y, si se pide, aprueba el anuncio. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberAsset(ctx, "inmueble.anuncio");
  if (r.error) return r.error;
  const prev = r.asset.listing as Listing | null;
  if (!prev) return NextResponse.json({ error: "Primero genera el anuncio." }, { status: 409 });
  const parsed = Save.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Revisa el título y la descripción de cada idioma." }, { status: 400 });
  const { approve, ...texts } = parsed.data;
  if (approve) { const no = await permit(r.m, "anuncio.aprobar", { entity: "inmueble", id: r.asset.id }); if (no) return no; }
  const listing: Listing = { ...prev, ...texts, approved_at: approve ? new Date().toISOString() : null, approved_by: approve ? r.m.userId : null };
  const db = createAdminClient();
  await db.from("agency_assets").update({ listing, updated_at: new Date().toISOString() }).eq("agency_id", r.m.agency.id).eq("id", r.asset.id);
  if (approve) await db.from("agency_activities").insert({ agency_id: r.m.agency.id, asset_id: r.asset.id, kind: "sistema", actor: "sistema", section: "anuncio", done_at: new Date().toISOString(), body: `Anuncio aprobado por ${r.m.email ?? "la agencia"}.`, created_by: r.m.userId });
  return NextResponse.json({ listing });
}

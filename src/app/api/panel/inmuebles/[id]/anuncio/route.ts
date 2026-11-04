import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberAsset } from "@/lib/agency/api-auth";
import { generateListing } from "@/lib/ai/agency-agents";
import { mediaForListing } from "@/lib/agency/files";
import { ceeLetterFrom, listingWarnings, type Listing } from "@/lib/agency/automations";
import type { AgencyDoc } from "@/lib/agency/alerts";
import type { ReportSections } from "@/lib/report/types";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 120;

/** Agente de anuncios: genera (o regenera) el anuncio en ES/CA/EN con la ficha técnica. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberAsset(ctx);
  if (r.error) return r.error;
  const lim = await limited("writer", r.m.agency.id);
  if (lim) return lim;
  const a = r.asset;
  if (!a.report_id) return NextResponse.json({ error: "Espera a que el informe del inmueble esté listo." }, { status: 409 });
  const { notes } = (await req.json().catch(() => ({}))) as { notes?: string };
  const db = createAdminClient();
  const [{ data: docs }, { data: rep }] = await Promise.all([
    db.from("agency_documents").select("kind, issued_at, expires_at, created_at, extracted").eq("asset_id", a.id),
    db.from("reports").select("sections, properties(built_m2)").eq("id", a.report_id).single(),
  ]);
  const sections = rep?.sections as ReportSections | undefined;
  const ceeCheck = sections?.edificio?.find((c) => c.id === "cee");
  const ceeLetter = ceeLetterFrom((docs ?? []) as AgencyDoc[], ceeCheck?.detail);
  const prop = (Array.isArray(rep?.properties) ? rep?.properties[0] : rep?.properties) as { built_m2: number | null } | null;
  try {
    const media = await mediaForListing(a.id);
    const out = await generateListing(a.report_id, { media, operation: a.operation, price: a.price ? Number(a.price) : null, m2: a.m2 ? Number(a.m2) : null, title: a.title, floor: a.floor, door: a.door, ceeLetter, notes: notes?.slice(0, 1500) ?? null });
    const listing: Listing = { ...out, warnings: listingWarnings({ ceeLetter, advertisedM2: a.m2 ? Number(a.m2) : null, catastroM2: prop?.built_m2 ? Number(prop.built_m2) : null, price: a.price ? Number(a.price) : null }), generated_at: new Date().toISOString(), approved_at: null, approved_by: null };
    await db.from("agency_assets").update({ listing, updated_at: new Date().toISOString() }).eq("id", a.id);
    await db.from("agency_activities").insert({ agency_id: r.m.agency.id, asset_id: a.id, kind: "sistema", actor: "ia", section: "anuncio", done_at: new Date().toISOString(), body: "El agente de anuncios ha preparado un anuncio nuevo.", created_by: r.m.userId });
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
  const r = await memberAsset(ctx);
  if (r.error) return r.error;
  const prev = r.asset.listing as Listing | null;
  if (!prev) return NextResponse.json({ error: "Primero genera el anuncio." }, { status: 409 });
  const parsed = Save.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Revisa el título y la descripción de cada idioma." }, { status: 400 });
  const { approve, ...texts } = parsed.data;
  const listing: Listing = { ...prev, ...texts, approved_at: approve ? new Date().toISOString() : null, approved_by: approve ? r.m.userId : null };
  const db = createAdminClient();
  await db.from("agency_assets").update({ listing, updated_at: new Date().toISOString() }).eq("id", r.asset.id);
  if (approve) await db.from("agency_activities").insert({ agency_id: r.m.agency.id, asset_id: r.asset.id, kind: "sistema", actor: "sistema", section: "anuncio", done_at: new Date().toISOString(), body: `Anuncio aprobado por ${r.m.email ?? "la agencia"}.`, created_by: r.m.userId });
  return NextResponse.json({ listing });
}

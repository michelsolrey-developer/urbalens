import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { agencyFromApiKey } from "@/lib/agency/service";
import { findAsset, origin, toPublic } from "@/lib/agency/api";
import { deleteAssetWithFiles } from "@/lib/agency/files";
import { agencyAccess } from "@/lib/accounts-core";
import { TRIAL_OVER } from "@/lib/agency/service";

/** Estado, alertas y enlaces de un inmueble por su referencia del CRM (o su id de Urbalens). */
export async function GET(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const agencyId = await agencyFromApiKey(req);
  if (!agencyId) return NextResponse.json({ error: "Clave de API no válida." }, { status: 401 });
  const { ref } = await ctx.params;
  const a = await findAsset(agencyId, decodeURIComponent(ref));
  if (!a) return NextResponse.json({ error: "Inmueble no encontrado." }, { status: 404 });
  return NextResponse.json(toPublic(a, origin(req)));
}

/** Baja de un inmueble (vendido, retirado…). */
export async function DELETE(req: Request, ctx: { params: Promise<{ ref: string }> }) {
  const agencyId = await agencyFromApiKey(req);
  if (!agencyId) return NextResponse.json({ error: "Clave de API no válida." }, { status: 401 });
  const { ref } = await ctx.params;
  const a = await findAsset(agencyId, decodeURIComponent(ref));
  if (!a) return NextResponse.json({ error: "Inmueble no encontrado." }, { status: 404 });
  const { data: ag } = await createAdminClient().from("agencies").select("plan, trial_ends_at").eq("id", agencyId).single();
  if (ag && !agencyAccess(ag).writable) return NextResponse.json({ error: TRIAL_OVER }, { status: 402 });
  await deleteAssetWithFiles(agencyId, a.id as string);
  return new NextResponse(null, { status: 204 });
}

import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { agencyFromApiKey } from "@/lib/agency/service";
import { findAsset, origin, toPublic } from "@/lib/agency/api";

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
  await createAdminClient().from("agency_assets").delete().eq("id", a.id as string).eq("agency_id", agencyId);
  return new NextResponse(null, { status: 204 });
}

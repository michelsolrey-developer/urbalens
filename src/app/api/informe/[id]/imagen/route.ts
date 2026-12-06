import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { mediaUrl, type MediaKind } from "@/lib/report/media-core";
import type { ReportSections } from "@/lib/report/types";

export const maxDuration = 20;
const UUID = /^[0-9a-f-]{36}$/i;
const KIND = /^(fachada|parcela|aerea|h-\d{4})$/;

/**
 * Sirve una imagen oficial del inmueble de un informe (fachada, vista aérea, lindes o vista antigua).
 * Se pide al servicio público y se guarda en la caché de Vercel 30 días: el servicio solo se consulta una vez.
 */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const u = new URL(req.url);
  const kind = u.searchParams.get("tipo") ?? "";
  const layer = u.searchParams.get("capa") === "lineas" ? "lineas" : "fondo";
  if (!UUID.test(id) || !KIND.test(kind)) return new NextResponse(null, { status: 404 });
  const { data: r } = await createAdminClient().from("reports").select("sections, properties(lat, lon, parcel_ref, ref_catastral)").eq("id", id).maybeSingle();
  const p = (Array.isArray(r?.properties) ? r?.properties[0] : r?.properties) as { lat: number | null; lon: number | null; parcel_ref: string | null; ref_catastral: string } | null;
  if (!r || !p?.lat || !p?.lon) return new NextResponse(null, { status: 404 });
  const region = (r.sections as ReportSections | null)?.zona?.region ?? null;
  const src = mediaUrl(kind as MediaKind, { lat: p.lat, lon: p.lon, parcelRef: p.parcel_ref ?? p.ref_catastral?.slice(0, 14), region }, layer);
  if (!src) return new NextResponse(null, { status: 404 });
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(15_000), headers: { "user-agent": "Urbalens/1.0 (informe de vivienda)" } });
    const type = res.headers.get("content-type") ?? "";
    // Los WMS devuelven los errores como XML con estado 200: solo pasan imágenes de verdad.
    if (!res.ok || !type.startsWith("image/")) return new NextResponse(null, { status: 404, headers: { "cache-control": "public, s-maxage=3600" } });
    const buf = await res.arrayBuffer();
    // Imagen vacía: la fachada «sin foto» del Catastro pesa poco, y una vista aérea en blanco (el servicio no cubre ese
    // punto o ese año) pesa unos pocos KB frente a los más de 50 KB de una de verdad. Las lindes son PNG transparentes ligeros.
    const min = kind === "fachada" ? 1500 : layer === "lineas" ? 1000 : 15_000;
    if (buf.byteLength < min) return new NextResponse(null, { status: 404, headers: { "cache-control": "public, s-maxage=86400" } });
    return new NextResponse(buf, { headers: { "content-type": type, "cache-control": "public, max-age=86400, s-maxage=2592000, immutable" } });
  } catch {
    return new NextResponse(null, { status: 404, headers: { "cache-control": "public, s-maxage=600" } });
  }
}

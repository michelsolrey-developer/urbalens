import { NextResponse } from "next/server";
import { mediaUrl } from "@/lib/report/media-core";

export const maxDuration = 20;
const PARCEL = /^[0-9A-Z]{14}$/;

/**
 * Foto de fachada del Catastro por referencia de parcela, para confirmar el edificio en el buscador antes de pedir
 * el informe. Mismo filtro que las imágenes del informe: solo pasan fotos de verdad, y se guarda en caché.
 */
export async function GET(req: Request) {
  const parcel = new URL(req.url).searchParams.get("parcela")?.toUpperCase() ?? "";
  if (!PARCEL.test(parcel)) return new NextResponse(null, { status: 404 });
  const src = mediaUrl("fachada", { lat: 0, lon: 0, parcelRef: parcel });
  if (!src) return new NextResponse(null, { status: 404 });
  try {
    const res = await fetch(src, { signal: AbortSignal.timeout(12_000), headers: { "user-agent": "Urbalens/1.0 (informe de vivienda)" } });
    const type = res.headers.get("content-type") ?? "";
    if (!res.ok || !type.startsWith("image/")) return new NextResponse(null, { status: 404, headers: { "cache-control": "public, s-maxage=3600" } });
    const buf = await res.arrayBuffer();
    // La imagen «sin foto» del Catastro pesa muy poco.
    if (buf.byteLength < 1500) return new NextResponse(null, { status: 404, headers: { "cache-control": "public, s-maxage=86400" } });
    return new NextResponse(buf, { headers: { "content-type": type, "cache-control": "public, max-age=86400, s-maxage=2592000, immutable" } });
  } catch {
    return new NextResponse(null, { status: 404, headers: { "cache-control": "public, s-maxage=600" } });
  }
}

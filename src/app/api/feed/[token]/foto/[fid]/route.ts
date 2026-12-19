import { NextResponse } from "next/server";
import { agencyByFeedToken, feedPhotoUrl } from "@/lib/agency/portals";

export const dynamic = "force-dynamic";

/**
 * Enlace estable a una foto del feed: los portales descargan las fotos cuando quieren, pero el almacén
 * es privado. Redirige a un enlace firmado de una hora, solo para fotos de inmuebles publicados.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ token: string; fid: string }> }) {
  const { token, fid } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/i.test(fid)) return new NextResponse("Not found", { status: 404 });
  const ag = await agencyByFeedToken(token);
  if (!ag) return new NextResponse("Not found", { status: 404 });
  const url = await feedPhotoUrl(ag.id as string, fid);
  if (!url) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "public, max-age=600", "X-Robots-Tag": "noindex" } });
}

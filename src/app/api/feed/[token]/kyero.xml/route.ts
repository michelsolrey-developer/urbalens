import { NextResponse } from "next/server";
import { agencyByFeedToken, portalAssets } from "@/lib/agency/portals";
import { kyeroFeed } from "@/lib/agency/portals-core";
import { agencyAccess } from "@/lib/accounts-core";
import { limited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Feed XML de la agencia en formato Kyero V3 (Kyero, thinkSPAIN y otros portales). URL privada con un
 * código secreto. Solo incluye inmuebles con el anuncio aprobado, marcados para portales y completos.
 */
export async function GET(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const ag = await agencyByFeedToken(token);
  if (!ag) return new NextResponse("Not found", { status: 404 });
  const lim = await limited("feed", ag.id as string);
  if (lim) return lim;
  const base = new URL(req.url).origin;
  // Con la prueba terminada (solo lectura) el feed sale vacío: los portales retiran los anuncios.
  const items = agencyAccess(ag as { plan: string; trial_ends_at: string | null }).writable ? (await portalAssets(ag.id as string)).filter((x) => !x.missing.length) : [];
  const xml = kyeroFeed(items, { photoUrl: (id) => `${base}/api/feed/${token}/foto/${id}`, pageUrl: () => null });
  return new NextResponse(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900", "X-Robots-Tag": "noindex" } });
}

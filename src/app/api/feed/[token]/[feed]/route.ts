import { NextResponse } from "next/server";
import { agencyByFeedToken, feedItems } from "@/lib/agency/portals";
import { kyeroFeed, PORTALS, type PortalId } from "@/lib/agency/portals-core";
import { agencyAccess } from "@/lib/accounts-core";
import { limited } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

/**
 * Feed XML de la agencia para un portal concreto («kyero.xml», «thinkspain.xml»), en formato Kyero V3.
 * URL privada con un código secreto. Solo incluye los inmuebles elegidos para ese portal, con el
 * anuncio aprobado y completos.
 */
export async function GET(req: Request, ctx: { params: Promise<{ token: string; feed: string }> }) {
  const { token, feed } = await ctx.params;
  const portal = feed.replace(/\.xml$/, "") as PortalId;
  if (!feed.endsWith(".xml") || !(portal in PORTALS) || PORTALS[portal].how !== "feed") return new NextResponse("Not found", { status: 404 });
  const ag = await agencyByFeedToken(token);
  if (!ag) return new NextResponse("Not found", { status: 404 });
  const lim = await limited("feed", ag.id as string);
  if (lim) return lim;
  const base = new URL(req.url).origin;
  // Con la prueba terminada (solo lectura) el feed sale vacío: los portales retiran los anuncios.
  const items = agencyAccess(ag as { plan: string; trial_ends_at: string | null }).writable ? await feedItems(ag.id as string, portal) : [];
  const xml = kyeroFeed(items, { photoUrl: (id) => `${base}/api/feed/${token}/foto/${id}`, pageUrl: () => null });
  return new NextResponse(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=900", "X-Robots-Tag": "noindex" } });
}

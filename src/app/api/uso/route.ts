import { NextResponse } from "next/server";
import { z } from "zod";
import { limited } from "@/lib/rate-limit";
import { currentUser } from "@/lib/agency/service";
import { trackView } from "@/lib/backoffice/server";

const Body = z.object({ path: z.string().min(1).max(500) });

/** Página del panel vista (la envía UsageBeacon). Sin sesión no se apunta nada. */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new NextResponse(null, { status: 403 });
  const user = await currentUser();
  if (!user) return new NextResponse(null, { status: 204 });
  const stop = await limited("usage", user.id);
  if (stop) return stop;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  await trackView(parsed.data.path);
  return new NextResponse(null, { status: 204 });
}

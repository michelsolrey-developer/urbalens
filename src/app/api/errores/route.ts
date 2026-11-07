import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, limited } from "@/lib/rate-limit";
import { ignorableClientError } from "@/lib/backoffice/core";
import { logError, who } from "@/lib/backoffice/server";

const Body = z.object({
  message: z.string().min(1).max(1000),
  stack: z.string().max(8000).nullish(),
  path: z.string().max(500).nullish(),
  source: z.string().max(500).nullish(),
  digest: z.string().max(100).nullish(),
});

/** Errores del navegador (los envía ErrorReporter o la pantalla de error). */
export async function POST(req: Request) {
  // Solo desde nuestras propias páginas.
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new NextResponse(null, { status: 403 });
  const stop = await limited("clientError", clientIp(req));
  if (stop) return stop;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const b = parsed.data;
  if (ignorableClientError(b.message, b.source)) return new NextResponse(null, { status: 204 });
  const w = await who();
  await logError({ source: "navegador", message: b.message, stack: b.stack, path: b.path, digest: b.digest, userAgent: req.headers.get("user-agent"), userId: w?.userId, agencyId: w?.agencyId });
  return new NextResponse(null, { status: 204 });
}

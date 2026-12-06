import { NextResponse } from "next/server";
import { z } from "zod";
import { clientIp, limited } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { FUNNEL_STEPS } from "@/lib/funnel";

const Body = z.object({
  step: z.enum(FUNNEL_STEPS),
  kind: z.enum(["compra", "alquiler"]).nullish(),
  ms: z.number().int().min(0).max(599_999).nullish(),
  lang: z.enum(["es", "en"]).nullish(),
  device: z.enum(["movil", "escritorio"]).nullish(),
});

/** Un paso del embudo de particulares. Anónimo: no se guarda usuario, IP ni dirección (la IP solo frena abusos). */
export async function POST(req: Request) {
  const origin = req.headers.get("origin");
  if (origin && new URL(origin).host !== req.headers.get("host")) return new NextResponse(null, { status: 403 });
  const stop = await limited("funnel", clientIp(req));
  if (stop) return stop;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const { error } = await createAdminClient().from("funnel_events").insert(parsed.data);
  if (error) console.error("funnel", error.message);
  return new NextResponse(null, { status: 204 });
}

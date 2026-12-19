import { NextResponse } from "next/server";
import { z } from "zod";
import { declarePower } from "@/lib/agency/representation";
import { clientIp, limited } from "@/lib/rate-limit";

const Body = z.object({ registries: z.array(z.enum(["represent", "rea", "documento"])).min(1), expires_at: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional() });

/** El propietario indica que ya ha otorgado la autorización. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const lim = await limited("ownerLink", clientIp(req));
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Indica dónde has otorgado la autorización." }, { status: 400 });
  try {
    await declarePower((await ctx.params).token, parsed.data.registries, parsed.data.expires_at ?? null);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido guardar." }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { memberAsset } from "@/lib/agency/api-auth";
import { draftReply } from "@/lib/ai/agency-agents";
import type { Listing } from "@/lib/agency/automations";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 90;

const Body = z.object({ message: z.string().trim().min(5).max(4000) });

/** Borrador de respuesta a un interesado con los datos del expediente y el anuncio. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberAsset(ctx, "inmueble.respuesta");
  if (r.error) return r.error;
  const lim = await limited("writer", r.m.agency.id);
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Pega el mensaje del interesado." }, { status: 400 });
  const l = r.asset.listing as Listing | null;
  try {
    const text = await draftReply(r.asset.report_id, { agency: r.m.agency.name, listing: l ? `${l.es.title}\n${l.es.description}` : null, message: parsed.data.message, operation: r.asset.operation, price: r.asset.price ? Number(r.asset.price) : null });
    return NextResponse.json({ text });
  } catch (e) {
    console.error("reply", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido redactar la respuesta." }, { status: 502 });
  }
}

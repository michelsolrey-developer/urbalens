import { NextResponse } from "next/server";
import { z } from "zod";
import { friendlyError, resolveProperty } from "@/lib/report/build";
import { toCandidates } from "@/lib/agency/assistant-core";
import { clientIp, limited } from "@/lib/rate-limit";

export const maxDuration = 60;

const Body = z.object({
  query: z.string().trim().min(5).max(200),
  floor: z.string().trim().max(10).optional(),
  door: z.string().trim().max(10).optional(),
});

/** Paso 1 del informe: finca e inmuebles del Catastro para que la persona confirme la vivienda. */
export async function POST(req: Request) {
  const lim = await limited("locate", clientIp(req));
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Escribe una dirección con calle y número, o una referencia catastral." }, { status: 400 });
  try {
    const p = await resolveProperty({ ...parsed.data, kind: "compra" });
    const candidates = toCandidates(p.units.length ? p.units : p.unit ? [p.unit] : []);
    return NextResponse.json({
      address: p.address, parcelRef: p.parcelRef, candidates,
      suggestedRef: p.unit?.ref ?? (candidates.length === 1 ? candidates[0].ref : null),
    });
  } catch (e) {
    console.error("locate", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 502 });
  }
}

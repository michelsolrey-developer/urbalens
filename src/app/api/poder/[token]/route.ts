import { NextResponse } from "next/server";
import { z } from "zod";
import { createUpload } from "@/lib/agency/files";
import { powerContext } from "@/lib/agency/representation";
import { limited } from "@/lib/rate-limit";

const Body = z.object({ name: z.string().trim().min(1).max(200), size: z.number().int().positive(), mime: z.string().max(120).default("application/octet-stream") });

/** El propietario sube el justificante del apoderamiento o la autorización firmada. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const c = await powerContext((await ctx.params).token);
  if (!c) return NextResponse.json({ error: "Este enlace ya no está activo." }, { status: 404 });
  const lim = await limited("linkPrepare", c.power.id);
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Archivo no válido." }, { status: 400 });
  try {
    return NextResponse.json(await createUpload(c.m, c.asset.id, { ...parsed.data, section: "documentos" }, null, c.power.id));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido preparar la subida." }, { status: 400 });
  }
}

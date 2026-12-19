import { NextResponse } from "next/server";
import { z } from "zod";
import { createUpload } from "@/lib/agency/files";
import { LINK_MAX_FILES, linkContext } from "@/lib/agency/upload-links";
import { limited } from "@/lib/rate-limit";

const Body = z.object({ name: z.string().trim().min(1).max(200), size: z.number().int().positive(), mime: z.string().max(120).default("application/octet-stream"), section: z.enum(["documentos", "multimedia"]).default("documentos") });

/** Enlace de subida (sin cuenta): prepara la subida directa de un documento al expediente. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string }> }) {
  const c = await linkContext((await ctx.params).token);
  if (!c) return NextResponse.json({ error: "Este enlace ha caducado o ya no está activo. Pide uno nuevo a la inmobiliaria." }, { status: 404 });
  if (c.link.uploads >= LINK_MAX_FILES) return NextResponse.json({ error: "Se ha alcanzado el máximo de archivos de este enlace. Pide uno nuevo a la inmobiliaria." }, { status: 429 });
  const lim = await limited("linkPrepare", c.link.id);
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Archivo no válido." }, { status: 400 });
  try {
    return NextResponse.json(await createUpload(c.m, c.asset.id, { ...parsed.data, section: "documentos" }, c.link.id));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido preparar la subida." }, { status: 400 });
  }
}

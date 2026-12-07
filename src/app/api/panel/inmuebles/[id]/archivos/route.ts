import { NextResponse } from "next/server";
import { z } from "zod";
import { memberAsset } from "@/lib/agency/api-auth";
import { createUpload } from "@/lib/agency/files";

const Body = z.object({
  name: z.string().trim().min(1).max(200),
  size: z.number().int().positive(),
  mime: z.string().max(120).default("application/octet-stream"),
  section: z.enum(["documentos", "multimedia"]),
});

/** Prepara la subida directa de un archivo al almacén privado (devuelve un enlace firmado de un solo uso). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberAsset(ctx, "documento.subir");
  if (r.error) return r.error;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Archivo no válido." }, { status: 400 });
  try {
    return NextResponse.json(await createUpload(r.m, r.asset.id, parsed.data));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido preparar la subida." }, { status: 400 });
  }
}

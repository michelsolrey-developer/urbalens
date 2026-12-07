import { NextResponse } from "next/server";
import { z } from "zod";
import { member } from "@/lib/agency/api-auth";
import { getFile, processFile } from "@/lib/agency/files";
import type { DocKind } from "@/lib/agency/alerts";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 300;

const Body = z.object({
  preview: z.object({ data: z.string().max(4_000_000), mediaType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]) }).nullable().optional(),
  hint: z.string().max(30).nullable().optional(),
});

/** Tras subir el archivo: la IA lee el documento o describe la foto y se vincula al expediente. */
export async function POST(req: Request, ctx: { params: Promise<{ fid: string }> }) {
  const r = await member("archivo.procesar");
  if (r.error) return r.error;
  const lim = await limited("files", r.m.agency.id);
  if (lim) return lim;
  const file = await getFile(r.m, (await ctx.params).fid);
  if (!file) return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  try {
    return NextResponse.json(await processFile(r.m, file, { preview: parsed.data.preview ?? null, hint: (parsed.data.hint as DocKind | null) ?? null }));
  } catch (e) {
    console.error("process file", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido leer el archivo." }, { status: 502 });
  }
}

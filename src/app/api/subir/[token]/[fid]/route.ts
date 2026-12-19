import { NextResponse } from "next/server";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { processFile, type FileRow } from "@/lib/agency/files";
import { countUpload, linkContext } from "@/lib/agency/upload-links";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 300;

const Body = z.object({ preview: z.object({ data: z.string().max(4_000_000), mediaType: z.enum(["image/jpeg", "image/png", "image/webp", "image/gif"]) }).nullable().optional() });

/** Enlace de subida: tras subir, la IA lee el documento y lo añade al expediente. */
export async function POST(req: Request, ctx: { params: Promise<{ token: string; fid: string }> }) {
  const { token, fid } = await ctx.params;
  const c = await linkContext(token);
  if (!c) return NextResponse.json({ error: "Este enlace ha caducado o ya no está activo." }, { status: 404 });
  const lim = await limited("uploadLink", c.link.id);
  if (lim) return lim;
  if (!/^[0-9a-f-]{36}$/i.test(fid)) return NextResponse.json({ error: "Archivo no válido." }, { status: 400 });
  const { data: file } = await createAdminClient().from("agency_files").select("id, asset_id, category, name, mime, size, path, status, error, doc_kind, document_id, room, ai_description, created_at, uploaded_by, link_id").eq("agency_id", c.link.agency_id).eq("id", fid).eq("link_id", c.link.id).maybeSingle();
  if (!file) return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  try {
    const r = await processFile(c.m, file as FileRow, { preview: parsed.success ? parsed.data.preview ?? null : null, via: c.link.audience === "propietario" ? "el propietario" : "el administrador de fincas" });
    await countUpload(c.link.id, c.link.uploads);
    return NextResponse.json(r);
  } catch (e) {
    await countUpload(c.link.id, c.link.uploads);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido leer el archivo." }, { status: 502 });
  }
}

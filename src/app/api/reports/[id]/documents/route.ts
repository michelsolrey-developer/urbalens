import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { crossCheck, DOC_KINDS, extractDocument, type DocKind } from "@/lib/ai/documents";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 120;

const Body = z.object({
  kind: z.enum(Object.keys(DOC_KINDS) as [DocKind, ...DocKind[]]),
  text: z.string().trim().min(60, "Pega al menos un párrafo del documento.").max(80_000),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión para usar el lector de documentos." }, { status: 401 });
  const lim = await limited("reader", user.id);
  if (lim) return lim;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Datos no válidos." }, { status: 400 });

  const db = createAdminClient();
  const { data: report } = await db.from("reports").select("id, user_id, unlocked_at, input, properties(ref_catastral, built_m2)").eq("id", id).maybeSingle();
  if (!report) return NextResponse.json({ error: "Informe no encontrado." }, { status: 404 });
  // Solo quien creó el informe (los informes antiguos sin dueño siguen abiertos a cualquier cuenta).
  if (!report.unlocked_at || (report.user_id && report.user_id !== user.id)) return NextResponse.json({ error: "Solo quien creó el informe puede usar el lector de documentos." }, { status: 403 });
  const prop = (Array.isArray(report.properties) ? report.properties[0] : report.properties) as { ref_catastral: string; built_m2: number | null } | null;

  try {
    const doc = await extractDocument(parsed.data.kind, parsed.data.text);
    const checks = crossCheck(doc, { ref: prop?.ref_catastral, builtM2: prop?.built_m2 ? Number(prop.built_m2) : null, advertisedM2: (report.input as { advertisedM2?: number }).advertisedM2 ?? null });
    await db.from("documents").insert({ report_id: id, user_id: user.id, kind: parsed.data.kind, text_excerpt: parsed.data.text.slice(0, 2000), extracted: { ...doc, checks } });
    return NextResponse.json({ doc, checks });
  } catch (e) {
    console.error("extractDocument", e);
    return NextResponse.json({ error: "No hemos podido leer el documento. Vuelve a intentarlo." }, { status: 502 });
  }
}

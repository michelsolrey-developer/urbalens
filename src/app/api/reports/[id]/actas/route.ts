import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { extractActas, shareOf } from "@/lib/ai/actas";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 120;

const Body = z.object({
  text: z.string().trim().min(80, "Pega al menos un párrafo de las actas.").max(120_000),
  coefPct: z.coerce.number().min(0).max(100).default(0),
});

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión para usar el lector de actas." }, { status: 401 });
  const lim = await limited("reader", user.id);
  if (lim) return lim;

  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Datos no válidos." }, { status: 400 });

  const db = createAdminClient();
  const { data: report } = await db.from("reports").select("id, user_id, unlocked_at").eq("id", id).maybeSingle();
  if (!report) return NextResponse.json({ error: "Informe no encontrado." }, { status: 404 });
  // Solo quien creó el informe (los informes antiguos sin dueño siguen abiertos a cualquier cuenta).
  if (!report.unlocked_at || (report.user_id && report.user_id !== user.id)) return NextResponse.json({ error: "Solo quien creó el informe puede usar el lector de documentos." }, { status: 403 });

  try {
    const actas = await extractActas(parsed.data.text);
    const share = shareOf(actas, parsed.data.coefPct);
    await db.from("documents").insert({
      report_id: id, user_id: user.id, kind: "actas",
      text_excerpt: parsed.data.text.slice(0, 2000),
      extracted: { ...actas, share, coefPct: parsed.data.coefPct },
    });
    return NextResponse.json({ actas, share });
  } catch (e) {
    console.error("extractActas", e);
    return NextResponse.json({ error: "No hemos podido leer las actas. Vuelve a intentarlo." }, { status: 502 });
  }
}

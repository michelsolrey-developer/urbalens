import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reviewListingPhotos } from "@/lib/ai/listing-photos";
import { limited } from "@/lib/rate-limit";
import type { ReportSections } from "@/lib/report/types";

export const maxDuration = 120;

// Las fotos llegan ya reducidas en el navegador (lado largo de 1.024 px, JPEG): unos 150-250 KB cada una.
// Vercel acepta como mucho 4,5 MB por petición: 8 fotos caben con margen.
const Body = z.object({
  photos: z.array(z.object({ data: z.string().min(100).max(520_000, "Una foto es demasiado grande."), mediaType: z.enum(["image/jpeg", "image/png", "image/webp"]) })).min(1, "Añade al menos una foto.").max(8, "Como mucho 8 fotos."),
});

/** Lee las fotos del anuncio y guarda lo que se ve en el informe. Las fotos no se guardan. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión para revisar las fotos del anuncio." }, { status: 401 });
  const lim = await limited("photos", user.id);
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Fotos no válidas." }, { status: 400 });

  const db = createAdminClient();
  const { data: report } = await db.from("reports").select("id, user_id, unlocked_at, input, sections, properties(built_m2, year_built)").eq("id", id).maybeSingle();
  if (!report) return NextResponse.json({ error: "Informe no encontrado." }, { status: 404 });
  if (!report.unlocked_at || (report.user_id && report.user_id !== user.id)) return NextResponse.json({ error: "Solo quien creó el informe puede revisar las fotos." }, { status: 403 });
  const p = (Array.isArray(report.properties) ? report.properties[0] : report.properties) as { built_m2: number | null; year_built: number | null } | null;
  const cee = (report.sections as ReportSections).edificio.find((c) => c.id === "cee");
  try {
    const review = await reviewListingPhotos(parsed.data.photos, { anio_edificio: p?.year_built ?? null, m2_construidos_catastro: p?.built_m2 ?? null, m2_del_anuncio: (report.input as { advertisedM2?: number }).advertisedM2 ?? null, certificado_energetico: cee?.level !== "unknown" ? cee?.detail ?? null : null });
    await db.from("reports").update({ photo_review: review }).eq("id", id);
    return NextResponse.json({ review });
  } catch (e) {
    console.error("listing photos", e);
    return NextResponse.json({ error: "No hemos podido revisar las fotos. Vuelve a intentarlo." }, { status: 502 });
  }
}

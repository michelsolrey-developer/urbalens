import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { powerContext } from "@/lib/agency/representation";
import { limited } from "@/lib/rate-limit";

/** Justificante subido: queda guardado en el expediente y vinculado a la autorización (no se lee con IA). */
export async function POST(_req: Request, ctx: { params: Promise<{ token: string; fid: string }> }) {
  const { token, fid } = await ctx.params;
  const c = await powerContext(token);
  if (!c) return NextResponse.json({ error: "Este enlace ya no está activo." }, { status: 404 });
  const lim = await limited("linkPrepare", c.power.id);
  if (lim) return lim;
  if (!/^[0-9a-f-]{36}$/i.test(fid)) return NextResponse.json({ error: "Archivo no válido." }, { status: 400 });
  const db = createAdminClient();
  const { data: file } = await db.from("agency_files").select("id, name").eq("agency_id", c.agency.id).eq("id", fid).eq("power_id", c.power.id).maybeSingle();
  if (!file) return NextResponse.json({ error: "Archivo no encontrado." }, { status: 404 });
  await db.from("agency_files").update({ status: "sin_lectura", updated_at: new Date().toISOString() }).eq("agency_id", c.agency.id).eq("id", fid);
  await db.from("agency_powers").update({ evidence_file_id: fid, updated_at: new Date().toISOString() }).eq("agency_id", c.agency.id).eq("id", c.power.id);
  await db.from("agency_activities").insert({ agency_id: c.agency.id, asset_id: c.asset.id, kind: "sistema", actor: "sistema", section: "representacion", body: `Justificante de la autorización recibido del propietario: ${file.name}.`, done_at: new Date().toISOString(), created_by: c.power.created_by });
  return NextResponse.json({ status: "sin_lectura" });
}

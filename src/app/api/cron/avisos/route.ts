import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { safeEqual } from "@/lib/security/safe-equal";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverPending, runDigests, syncAgency } from "@/lib/agency/notify";

export const maxDuration = 300;

/**
 * Vercel Cron (ver vercel.json), cada mañana: revisa todas las agencias (incluida la agenda del día),
 * envía las push guardadas durante la noche y, si el correo está configurado, los resúmenes.
 */
export async function GET(req: Request) {
  if (!safeEqual(req.headers.get("authorization"), `Bearer ${env.cronSecret()}`)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { data: agencies } = await createAdminClient().from("agencies").select("id").limit(5000);
  let created = 0;
  for (const a of agencies ?? []) created += await syncAgency(a.id, { push: false }).catch((e) => { console.error("avisos", a.id, e); return 0; });
  const pushed = await deliverPending({ morning: true });
  const digests = await runDigests(env.siteUrl());
  return NextResponse.json({ ok: true, agencies: agencies?.length ?? 0, created, pushed, digests });
}

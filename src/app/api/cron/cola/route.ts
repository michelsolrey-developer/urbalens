import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { runDue } from "@/lib/jobs/all";
import { settle } from "@/lib/messaging/service";
import { bearerKey } from "@/lib/cron-key";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

/**
 * Reloj de cada minuto. Lo llama pg_cron desde Supabase, y solo cuando hay algo que ya toca
 * (cron_work_due): pasos del Gestor IA, mensajes con su rato para deshacer ya pasado y trabajos de la cola.
 * La clave vive cifrada en el Vault de Supabase (cron_tick_key) y se comprueba allí: no está en el código
 * ni en Vercel. Llamarlo dos veces no hace nada dos veces: cada paso y cada trabajo se reclama de forma atómica.
 */
export async function GET(req: Request) {
  const key = bearerKey(req.headers.get("authorization"));
  if (!key) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const { data: ok, error } = await createAdminClient().rpc("cron_tick_ok", { p_key: key });
  if (error || ok !== true) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const started = Date.now();
  await settle().catch((e) => console.error("reloj: programados", e));
  const r = await runDue({ budgetMs: 40_000, limit: 10 });
  return NextResponse.json({ ok: true, ms: Date.now() - started, ...r });
}

import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { dailyConnections } from "@/lib/agency/connections";
import { runDue } from "@/lib/jobs/queue";

export const maxDuration = 300;

/** Tarea programada (vercel.json): renueva los avisos de Gmail y ejecuta los trabajos pendientes de la cola. */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${env.cronSecret()}`) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  await dailyConnections().catch((e) => console.error("conexiones", e));
  const r = await runDue({ budgetMs: 270_000, limit: 20 });
  return NextResponse.json({ ok: true, ...r });
}

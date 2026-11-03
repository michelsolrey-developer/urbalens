import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { runIngest } from "@/lib/ingest";

export const maxDuration = 300;

/** Vercel Cron (ver vercel.json). También se puede lanzar a mano con el mismo Bearer. */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${env.cronSecret()}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const report = await runIngest();
  return NextResponse.json({ ok: report.every((r) => !r.error), report });
}

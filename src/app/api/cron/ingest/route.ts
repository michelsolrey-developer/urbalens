import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { runIngest } from "@/lib/ingest";
import type { Job } from "@/lib/ingest/types";

export const maxDuration = 300;

const GROUPS = new Set(["diario", "semanal-a", "semanal-b", "semanal-c"]);

/**
 * Vercel Cron (ver vercel.json): /api/cron/ingest?group=diario|semanal-a|semanal-b|semanal-c
 * También a mano con el mismo Bearer y ?only=id1,id2 para lanzar fuentes concretas.
 */
export async function GET(req: Request) {
  if (req.headers.get("authorization") !== `Bearer ${env.cronSecret()}`) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }
  const url = new URL(req.url);
  const group = url.searchParams.get("group");
  const only = url.searchParams.get("only")?.split(",").filter(Boolean);
  const report = await runIngest({ group: group && GROUPS.has(group) ? (group as Job["group"]) : undefined, only });
  return NextResponse.json({ ok: report.every((r) => r.ok), report });
}

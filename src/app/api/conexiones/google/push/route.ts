import { NextResponse, after } from "next/server";
import { env } from "@/lib/env";
import { onGmailPush } from "@/lib/agency/connections";
import { runDue } from "@/lib/jobs/queue";

export const maxDuration = 60;

/** Aviso de Gmail por Pub/Sub (suscripción push con ?token=PUBSUB_TOKEN): hay correo nuevo en una bandeja conectada. */
export async function POST(req: Request) {
  const token = env.pubsubToken();
  if (!token || new URL(req.url).searchParams.get("token") !== token) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { message?: { data?: string } } | null;
  try {
    const d = JSON.parse(Buffer.from(body?.message?.data ?? "", "base64").toString("utf8")) as { emailAddress?: string; historyId?: string | number };
    if (d.emailAddress && d.historyId) await onGmailPush(d.emailAddress, String(d.historyId));
  } catch { /* aviso mal formado: se ignora (Pub/Sub no debe reintentarlo) */ }
  after(() => runDue({ budgetMs: 50_000 }).catch((e) => console.error("trabajos", e)));
  return new NextResponse(null, { status: 204 });
}

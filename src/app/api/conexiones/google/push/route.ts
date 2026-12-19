import { NextResponse, after } from "next/server";
import { env } from "@/lib/env";
import { receiveEvent } from "@/lib/channels/inbound";
import { parsePubsubPush } from "@/lib/channels/inbound-core";
import { runDue } from "@/lib/jobs/all";
import { safeEqual } from "@/lib/security/safe-equal";

export const maxDuration = 60;

/**
 * Aviso de Gmail por Pub/Sub (suscripción push con ?token=PUBSUB_TOKEN): hay correo nuevo en una bandeja conectada.
 * Se guarda una vez por id de mensaje de Pub/Sub (los reenvíos no se procesan dos veces), se responde al momento
 * y el trabajo sigue en la cola.
 */
export async function POST(req: Request) {
  if (!safeEqual(new URL(req.url).searchParams.get("token"), env.pubsubToken())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const push = parsePubsubPush(await req.json().catch(() => null));
  // Aviso mal formado: se responde 204 para que Pub/Sub no lo reintente.
  if (!push) return new NextResponse(null, { status: 204 });
  try {
    await receiveEvent("email", `gmail:${push.messageId}`, { source: "gmail_push", emailAddress: push.emailAddress, historyId: push.historyId });
  } catch (e) {
    // No se ha podido guardar: 500 para que Pub/Sub lo reintente más tarde.
    console.error("aviso de gmail", e);
    return NextResponse.json({ error: "No se ha podido guardar el aviso." }, { status: 500 });
  }
  after(() => runDue({ budgetMs: 50_000 }).catch((e) => console.error("trabajos", e)));
  return new NextResponse(null, { status: 204 });
}

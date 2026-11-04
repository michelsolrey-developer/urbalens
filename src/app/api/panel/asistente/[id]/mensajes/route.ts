import { NextResponse } from "next/server";
import { z } from "zod";
import { answerStream } from "@/lib/agency/assistant";
import { agencyAccess } from "@/lib/accounts-core";
import { TRIAL_OVER } from "@/lib/agency/service";
import { memberChat } from "@/lib/agency/api-auth";
import { getLang } from "@/i18n/server";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 120;

const Body = z.object({ message: z.string().trim().min(2).max(2000) });

/** Paso 3: pregunta sobre la vivienda validada. Responde en texto plano por streaming. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberChat(ctx);
  if ("error" in r) return r.error;
  const lim = await limited("assistant", r.m.userId);
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Escribe una pregunta." }, { status: 400 });
  if (!agencyAccess(r.m.agency).writable) return NextResponse.json({ error: TRIAL_OVER }, { status: 402 });
  if (!r.chat.verified_at) return NextResponse.json({ error: "Valida primero la referencia catastral de la vivienda." }, { status: 409 });
  try {
    const body = await answerStream(r.chat, parsed.data.message, await getLang());
    return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  } catch (e) {
    console.error("assistant answer", e);
    return NextResponse.json({ error: "No he podido responder ahora mismo. Vuelve a intentarlo." }, { status: 502 });
  }
}

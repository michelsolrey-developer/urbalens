import { NextResponse } from "next/server";
import { z } from "zod";
import { member } from "@/lib/agency/api-auth";
import { agencyAccess } from "@/lib/accounts-core";
import { TRIAL_OVER } from "@/lib/agency/service";
import { agentStream, createAgentChat, getAgentChat } from "@/lib/ai/agent";
import { getLang } from "@/i18n/server";

export const maxDuration = 300;

const Body = z.object({ chat_id: z.string().uuid().optional().nullable(), message: z.string().trim().min(1).max(12000) });

/** Un mensaje al agente de IA. Abre la conversación si no existe y responde en streaming (NDJSON). */
export async function POST(req: Request) {
  const r = await member();
  if ("error" in r) return r.error;
  if (!agencyAccess(r.m.agency).writable) return NextResponse.json({ error: TRIAL_OVER }, { status: 402 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Escribe un mensaje (máximo 12.000 caracteres)." }, { status: 400 });
  const chat = parsed.data.chat_id ? await getAgentChat(r.m, parsed.data.chat_id) : await createAgentChat(r.m, parsed.data.message);
  if (!chat) return NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 });
  return new Response(agentStream(r.m, chat, parsed.data.message, await getLang()), { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store", "X-Chat-Id": chat.id } });
}

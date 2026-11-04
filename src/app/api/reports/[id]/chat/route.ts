import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { streamReportAnswer } from "@/lib/ai/report-chat";
import { PARTICULAR_PROMPT, type ChatMessage } from "@/lib/agency/assistant-core";
import { REPORT_CHAT_LIMIT } from "@/lib/accounts-core";
import { getLang } from "@/i18n/server";

export const maxDuration = 120;

const Body = z.object({ message: z.string().trim().min(2).max(2000) });

/** Asistente del particular: preguntas sobre su informe, con un máximo por informe. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Entra en tu cuenta para preguntar sobre el informe." }, { status: 401 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Escribe una pregunta." }, { status: 400 });

  const db = createAdminClient();
  const { data: r } = await db.from("reports").select("id, user_id, unlocked_at").eq("id", id).maybeSingle();
  if (!r || r.user_id !== user.id || !r.unlocked_at) return NextResponse.json({ error: "Solo quien creó el informe puede preguntar sobre él." }, { status: 403 });

  const { data: chat } = await db.from("report_chats").upsert({ report_id: id, user_id: user.id }, { onConflict: "report_id,user_id", ignoreDuplicates: false }).select("id, messages, questions").single();
  if (!chat) return NextResponse.json({ error: "No he podido abrir la conversación." }, { status: 500 });
  if (chat.questions >= REPORT_CHAT_LIMIT) return NextResponse.json({ error: `Has llegado al máximo de ${REPORT_CHAT_LIMIT} preguntas para este informe.` }, { status: 429 });

  const history = (chat.messages ?? []) as ChatMessage[];
  const question = parsed.data.message;
  try {
    const body = await streamReportAnswer({
      reportId: id, system: PARTICULAR_PROMPT, history, question, lang: await getLang(),
      onDone: async (text) => {
        const at = new Date().toISOString();
        const next = [...history, { role: "user", text: question, at }, { role: "assistant", text, at }].slice(-60);
        await db.from("report_chats").update({ messages: next, questions: chat.questions + 1, updated_at: at }).eq("id", chat.id);
      },
    });
    return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store", "X-Questions-Left": String(REPORT_CHAT_LIMIT - chat.questions - 1) } });
  } catch (e) {
    console.error("report chat", e);
    return NextResponse.json({ error: "No he podido responder ahora mismo. Vuelve a intentarlo." }, { status: 502 });
  }
}

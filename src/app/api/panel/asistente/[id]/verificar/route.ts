import { NextResponse } from "next/server";
import { z } from "zod";
import { reportSummary, verifyChat } from "@/lib/agency/assistant";
import { friendlyError } from "@/lib/report/build";
import { memberChat } from "@/lib/agency/api-auth";

export const maxDuration = 300;

const Body = z.object({
  ref: z.string().trim().min(20).max(24),
  kind: z.enum(["compra", "alquiler"]).default("compra"),
  confirmed: z.literal(true),
});

/** Paso 2: el agente valida la referencia catastral y generamos el informe de esa vivienda. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberChat(ctx);
  if ("error" in r) return r.error;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Confirma que la referencia catastral corresponde a la vivienda." }, { status: 400 });
  if (r.chat.verified_at) return NextResponse.json({ chat: r.chat, summary: r.chat.report_id ? await reportSummary(r.chat.report_id) : null });
  try {
    const chat = await verifyChat(r.m, r.chat, parsed.data.ref, parsed.data.kind);
    return NextResponse.json({ chat, summary: chat.report_id ? await reportSummary(chat.report_id) : null });
  } catch (e) {
    console.error("assistant verify", e);
    const msg = e instanceof Error && /no corresponde|La prueba/.test(e.message) ? e.message : friendlyError(e);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}

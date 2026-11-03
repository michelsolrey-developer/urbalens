import { NextResponse } from "next/server";
import { addChatToPortfolio } from "@/lib/agency/assistant";
import { memberChat } from "@/lib/agency/api-auth";

/** Añade la vivienda validada a la cartera, con su informe. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberChat(ctx);
  if ("error" in r) return r.error;
  try {
    const assetId = await addChatToPortfolio(r.m, r.chat);
    return NextResponse.json({ assetId });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido añadir." }, { status: 400 });
  }
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { startChat } from "@/lib/agency/assistant";
import { friendlyError } from "@/lib/report/build";
import { member } from "@/lib/agency/api-auth";
import { limited } from "@/lib/rate-limit";

export const maxDuration = 60;

const Body = z.object({ query: z.string().trim().min(5).max(200) });

/** Paso 1: busca la finca y sus viviendas en el Catastro y abre la conversación. */
export async function POST(req: Request) {
  const r = await member("asistente.usar");
  if ("error" in r) return r.error;
  const lim = await limited("assistant", r.m.userId);
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Escribe la dirección con calle y número (y planta y puerta si las sabes), o la referencia catastral." }, { status: 400 });
  try {
    const chat = await startChat(r.m, parsed.data.query);
    return NextResponse.json({ chat }, { status: 201 });
  } catch (e) {
    console.error("assistant start", e);
    return NextResponse.json({ error: e instanceof Error && e.message.startsWith("La prueba") ? e.message : friendlyError(e) }, { status: 502 });
  }
}

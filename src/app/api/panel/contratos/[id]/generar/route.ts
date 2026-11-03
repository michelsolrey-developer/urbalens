import { NextResponse } from "next/server";
import { member } from "@/lib/agency/api-auth";
import { generateContract, getContract } from "@/lib/contracts/service";

export const maxDuration = 300;

/** El agente de contratos redacta el texto (puede tardar un par de minutos). */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await member();
  if (r.error) return r.error;
  const c = await getContract(r.m, (await ctx.params).id);
  if (!c) return NextResponse.json({ error: "Contrato no encontrado." }, { status: 404 });
  try {
    await generateContract(r.m, c);
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("contract", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido redactar el contrato." }, { status: 400 });
  }
}

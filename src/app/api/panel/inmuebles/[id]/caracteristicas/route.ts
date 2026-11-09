import { NextResponse } from "next/server";
import { z } from "zod";
import { memberAsset } from "@/lib/agency/api-auth";
import { limited } from "@/lib/rate-limit";
import { FeaturesSave, saveFeatures, understandFeatures } from "@/lib/agency/features";

export const maxDuration = 60;

const Body = z.object({ text: z.string().trim().min(4).max(4000), lang: z.enum(["es", "en"]).default("es") });

/** En la visita, paso 1: la IA entiende lo dictado y propone los cambios (no guarda nada). */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberAsset(ctx);
  if (r.error) return r.error;
  const stop = await limited("writer", r.m.agency.id);
  if (stop) return stop;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Escribe o dicta lo que ves: tipo, habitaciones, baños, ascensor, terraza, estado…" }, { status: 400 });
  try {
    return NextResponse.json(await understandFeatures(r.asset, parsed.data.text, parsed.data.lang));
  } catch (e) {
    console.error("características", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido entender el texto." }, { status: 502 });
  }
}

/** Paso 2: guarda lo que el agente ha confirmado. */
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await memberAsset(ctx);
  if (r.error) return r.error;
  const parsed = FeaturesSave.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  try {
    await saveFeatures(r.m, r.asset.id, parsed.data);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo guardar." }, { status: 500 });
  }
}

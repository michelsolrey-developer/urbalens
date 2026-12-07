import { NextResponse } from "next/server";
import { z } from "zod";
import { member } from "@/lib/agency/api-auth";
import { limited } from "@/lib/rate-limit";
import { understandIntake } from "@/lib/agency/intake";
import { INTAKE_ROLES } from "@/lib/agency/intake-core";

export const maxDuration = 60;

const Body = z.object({ text: z.string().trim().min(8).max(4000), role: z.enum(INTAKE_ROLES).nullish() });

/** Alta rápida, paso 1: la IA entiende lo que ha escrito o dictado el agente. */
export async function POST(req: Request) {
  const r = await member("inmueble.crear");
  if ("error" in r) return r.error;
  const stop = await limited("writer", r.m.agency.id);
  if (stop) return stop;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Escribe un poco más: quién es, qué quiere y, si lo sabes, la dirección o la cita." }, { status: 400 });
  try {
    return NextResponse.json(await understandIntake(r.m, parsed.data.text, parsed.data.role ?? null));
  } catch (e) {
    console.error("alta rápida", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido entender el texto." }, { status: 502 });
  }
}

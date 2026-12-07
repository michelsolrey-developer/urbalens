import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { member } from "@/lib/agency/api-auth";
import { createFromIntake, IntakeCreate } from "@/lib/agency/intake";

export const maxDuration = 60;

/** Alta rápida, paso 2: crea o enlaza el contacto, el inmueble, la oportunidad y la visita confirmados. */
export async function POST(req: Request) {
  const r = await member("inmueble.crear");
  if ("error" in r) return r.error;
  const parsed = IntakeCreate.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Revisa los datos." }, { status: 400 });
  try {
    const out = await createFromIntake(r.m, parsed.data);
    revalidatePath("/panel", "layout");
    return NextResponse.json(out);
  } catch (e) {
    console.error("alta rápida · crear", e);
    return NextResponse.json({ error: e instanceof Error ? e.message : "No se ha podido crear." }, { status: 400 });
  }
}

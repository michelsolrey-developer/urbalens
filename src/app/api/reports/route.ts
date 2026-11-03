import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createReport, friendlyError } from "@/lib/report/build";

export const maxDuration = 120;

const Body = z.object({
  query: z.string().trim().min(5).max(200),
  floor: z.string().trim().max(10).optional(),
  door: z.string().trim().max(10).optional(),
  price: z.coerce.number().positive().max(50_000_000).optional(),
  advertisedM2: z.coerce.number().positive().max(5_000).optional(),
  kind: z.enum(["compra", "alquiler"]).default("compra"),
});

export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Escribe una dirección con calle y número, o una referencia catastral." }, { status: 400 });
  }
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  try {
    const r = await createReport(parsed.data, user?.id ?? null);
    return NextResponse.json(r, { status: 201 });
  } catch (e) {
    console.error("createReport", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 502 });
  }
}

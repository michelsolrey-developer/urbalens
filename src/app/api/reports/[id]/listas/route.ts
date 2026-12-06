import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { limited } from "@/lib/rate-limit";

const List = z.enum(["visita", "firma"]);
const Item = z.object({ done: z.boolean().optional(), note: z.string().max(1000).optional() });
const Body = z.object({ list: List, state: z.record(z.string().max(80), Item).refine((s) => Object.keys(s).length <= 60) });
const UUID = /^[0-9a-f-]{36}$/i;

/** Las listas de visita y firma de un informe guardadas en la cuenta. Las protege RLS: cada persona, las suyas. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new NextResponse(null, { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const { data } = await supabase.from("report_checklists").select("list, state, updated_at").eq("report_id", id).eq("user_id", user.id);
  return NextResponse.json(Object.fromEntries((data ?? []).map((r) => [r.list, r.state])));
}

export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!UUID.test(id)) return new NextResponse(null, { status: 404 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return new NextResponse(null, { status: 401 });
  const stop = await limited("checklist", user.id);
  if (stop) return stop;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const { error } = await supabase.from("report_checklists").upsert(
    { report_id: id, user_id: user.id, list: parsed.data.list, state: parsed.data.state, updated_at: new Date().toISOString() },
    { onConflict: "report_id,user_id,list" },
  );
  if (error) { console.error("listas", error.message); return new NextResponse(null, { status: 500 }); }
  return new NextResponse(null, { status: 204 });
}

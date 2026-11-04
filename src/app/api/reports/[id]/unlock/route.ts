import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { claimAccountType, PARTICULAR_ONLY } from "@/lib/accounts";
import { CLAIM_COOKIE, FREE_REPORTS, parseClaimCookie } from "@/lib/accounts-core";

/** Desbloquea el informe completo con uno de los informes gratis de la cuenta de prueba. */
export async function POST(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Crea tu cuenta gratis para ver el informe completo." }, { status: 401 });
  if ((await claimAccountType(user.id, "particular")) !== "particular") return NextResponse.json({ error: PARTICULAR_ONLY }, { status: 403 });

  const db = createAdminClient();
  const { data: r } = await db.from("reports").select("id, user_id, unlocked_at").eq("id", id).maybeSingle();
  if (!r) return NextResponse.json({ error: "Informe no encontrado." }, { status: 404 });
  if (r.unlocked_at) return NextResponse.json({ ok: true });
  // Solo el dueño, o quien lo creó sin cuenta en este mismo navegador.
  const mine = r.user_id === user.id || (!r.user_id && parseClaimCookie((await cookies()).get(CLAIM_COOKIE)?.value).includes(id));
  if (!mine) return NextResponse.json({ error: "Este informe lo creó otra persona. Crea el tuyo desde la portada." }, { status: 403 });
  // Cuenta y desbloquea en una sola operación (con bloqueo por usuario): no se puede pasar del límite.
  const { data: ok, error } = await db.rpc("unlock_report", { p_report: id, p_user: user.id, p_limit: FREE_REPORTS });
  if (error) return NextResponse.json({ error: "No se ha podido desbloquear. Vuelve a intentarlo." }, { status: 500 });
  if (!ok) return NextResponse.json({ error: `Ya has usado tus ${FREE_REPORTS} informes gratis de la cuenta de prueba.` }, { status: 402 });
  return NextResponse.json({ ok: true });
}

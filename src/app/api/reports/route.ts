import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createReport, friendlyError } from "@/lib/report/build";
import { claimAccountType, getAccountType, reportsLeft } from "@/lib/accounts";
import { addToClaimCookie, CLAIM_COOKIE, FREE_REPORTS } from "@/lib/accounts-core";
import { createAdminClient } from "@/lib/supabase/admin";
import { clientIp, limited } from "@/lib/rate-limit";

export const maxDuration = 120;

const Body = z.object({
  ref: z.string().trim().transform((s) => s.replace(/\s/g, "").toUpperCase()).pipe(z.string().regex(/^[0-9A-Z]{20}$/)),
  confirmed: z.literal(true),
  price: z.coerce.number().positive().max(50_000_000).optional(),
  advertisedM2: z.coerce.number().positive().max(5_000).optional(),
  kind: z.enum(["compra", "alquiler"]).default("compra"),
});

/**
 * Paso 2: genera el informe de la vivienda que la persona ha confirmado por su referencia catastral.
 * Sin cuenta, o sin informes gratis, se guarda como vista previa; con cuenta de particular, completo.
 */
export async function POST(req: Request) {
  const lim = await limited("reportCreate", clientIp(req));
  if (lim) return lim;
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Elige la vivienda y confirma su referencia catastral." }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  let canUnlock = false;
  if (user) {
    const type = (await getAccountType(user.id)) ?? (await claimAccountType(user.id, "particular"));
    canUnlock = type === "particular" && (await reportsLeft(user.id)) > 0;
  }
  try {
    // «confirmed» solo sirve para validar la petición: no se pasa al informe.
    const { ref, confirmed, ...rest } = parsed.data;
    void confirmed;
    // Se crea como vista previa y se desbloquea después de forma atómica (cuenta los informes gratis).
    const r = await createReport({ query: ref, ...rest }, user?.id ?? null, { unlocked: false });
    let unlocked = false;
    if (user && canUnlock) {
      const { data } = await createAdminClient().rpc("unlock_report", { p_report: r.id, p_user: user.id, p_limit: FREE_REPORTS });
      unlocked = data === true;
    }
    const res = NextResponse.json({ id: r.id, unlocked }, { status: 201 });
    if (!user) {
      const jar = await cookies();
      res.cookies.set(CLAIM_COOKIE, addToClaimCookie(jar.get(CLAIM_COOKIE)?.value, r.id), { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 30 });
    }
    return res;
  } catch (e) {
    console.error("createReport", e);
    return NextResponse.json({ error: friendlyError(e) }, { status: 502 });
  }
}

import { NextResponse, after } from "next/server";
import { currentUser, getMembership, canManage } from "@/lib/agency/service";
import { env } from "@/lib/env";
import { readState, GOOGLE_SCOPES } from "@/lib/google/oauth-core";
import { exchangeCode, profile } from "@/lib/google/gmail";
import { saveGoogleConnection } from "@/lib/agency/connections";
import { runDue } from "@/lib/jobs/queue";

export const maxDuration = 60;

/** Vuelta de Google: comprueba el «state», guarda el token cifrado y lanza la primera lectura de la bandeja. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const back = (q: string) => NextResponse.redirect(`${u.origin}/panel/ajustes/correo?${q}`);
  if (u.searchParams.get("error")) return back("error=cancelado");
  const st = readState(u.searchParams.get("state"), env.connectionsKey());
  const user = await currentUser();
  if (!st || !user || user.id !== st.userId) return back("error=sesion");
  const m = await getMembership(user.id, user.email ?? null);
  if (!m || m.agency.id !== st.agencyId || !canManage(m)) return back("error=permiso");
  try {
    const t = await exchangeCode(u.searchParams.get("code") ?? "", `${u.origin}/api/conexiones/google/callback`);
    if (!t.refreshToken) return back("error=sin-token");
    if (!t.scope.includes("gmail.readonly")) return back("error=permisos-correo");
    const { emailAddress } = await profile(t.accessToken);
    await saveGoogleConnection(m.agency.id, user.id, emailAddress, t.refreshToken, t.scope.split(" ").filter((s) => GOOGLE_SCOPES.includes(s) || s.includes("gmail")));
  } catch (e) {
    console.error("google callback", e);
    return back("error=google");
  }
  after(() => runDue({ budgetMs: 50_000 }).catch((e) => console.error("trabajos", e)));
  return back("ok=google");
}

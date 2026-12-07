import { NextResponse } from "next/server";
import { canManage, requireMembership } from "@/lib/agency/service";
import { env } from "@/lib/env";
import { auditMember } from "@/lib/agency/audit";
import { googleAuthUrl, makeState } from "@/lib/google/oauth-core";

/** «Conectar con Google»: lleva a la pantalla de permisos de Google. Solo propietarios y administradores. */
export async function GET(req: Request) {
  const m = await requireMembership("/panel/ajustes/correo");
  const origin = new URL(req.url).origin;
  if (!canManage(m)) return NextResponse.redirect(`${origin}/panel/ajustes/correo?error=permiso`);
  await auditMember(m, "conexion.google");
  const url = googleAuthUrl({ clientId: env.googleClientId(), redirectUri: `${origin}/api/conexiones/google/callback`, state: makeState(m.agency.id, m.userId, env.connectionsKey()), loginHint: m.email });
  return NextResponse.redirect(url);
}

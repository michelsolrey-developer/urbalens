import "server-only";
import { NextResponse } from "next/server";
import { currentUser, getAssetForMember, getMembership, TRIAL_OVER } from "@/lib/agency/service";
import { agencyAccess } from "@/lib/accounts-core";
import { getChat } from "@/lib/agency/assistant";

/** Miembro de una agencia o respuesta de error lista para devolver. */
export async function member() {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Inicia sesión." }, { status: 401 }) } as const;
  const m = await getMembership(user.id, user.email ?? null);
  if (!m) return { error: NextResponse.json({ error: "Tu usuario no pertenece a ninguna agencia." }, { status: 403 }) } as const;
  return { m } as const;
}

/** Miembro + conversación suya. */
export async function memberChat(ctx: { params: Promise<{ id: string }> }) {
  const r = await member();
  if (r.error) return { error: r.error } as const;
  const chat = await getChat(r.m, (await ctx.params).id);
  if (!chat) return { error: NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 }) } as const;
  return { m: r.m, chat } as const;
}

/** Miembro con permiso de escritura (prueba vigente) + inmueble de su agencia. */
export async function memberAsset(ctx: { params: Promise<{ id: string }> }) {
  const r = await member();
  if (r.error) return { error: r.error } as const;
  if (!agencyAccess(r.m.agency).writable) return { error: NextResponse.json({ error: TRIAL_OVER }, { status: 402 }) } as const;
  const asset = await getAssetForMember(r.m, (await ctx.params).id);
  if (!asset) return { error: NextResponse.json({ error: "Inmueble no encontrado." }, { status: 404 }) } as const;
  return { m: r.m, asset } as const;
}

import "server-only";
import { NextResponse } from "next/server";
import { currentUser, getAssetForMember, getMembership, TRIAL_OVER, type Membership } from "@/lib/agency/service";
import { agencyAccess } from "@/lib/accounts-core";
import { getChat } from "@/lib/agency/assistant";
import { allowed, auditMember } from "@/lib/agency/audit";
import { ACTIONS, type ActionKey } from "@/lib/agency/audit-core";
import { minRole, ROLE_LABEL } from "@/lib/agency/roles-core";

const denied = (key: ActionKey) =>
  NextResponse.json({ error: `Tu rol no permite ${ACTIONS[key].label.toLowerCase()}. Hace falta el rol «${ROLE_LABEL[minRole(ACTIONS[key].perm)][0]}» o superior: pídeselo a un administrador.` }, { status: 403 });

/** Comprueba el permiso de una acción y, si cambia algo, la deja en el registro. */
export async function permit(m: Membership, key: ActionKey, target?: { entity?: string; id?: string | null }) {
  if (!(await allowed(m, key))) return denied(key);
  if (ACTIONS[key].perm !== "leer") await auditMember(m, key, { entity: target?.entity ?? null, entityId: target?.id ?? null });
  return null;
}

/** Miembro de una agencia (con el permiso de la acción, si se indica) o respuesta de error lista para devolver. */
export async function member(key?: ActionKey) {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Inicia sesión." }, { status: 401 }) } as const;
  const m = await getMembership(user.id, user.email ?? null);
  if (!m) return { error: NextResponse.json({ error: "Tu usuario no pertenece a ninguna agencia." }, { status: 403 }) } as const;
  if (key) { const no = await permit(m, key); if (no) return { error: no } as const; }
  return { m } as const;
}

/** Miembro + conversación suya. */
export async function memberChat(ctx: { params: Promise<{ id: string }> }, key: ActionKey = "asistente.usar") {
  const r = await member(key);
  if (r.error) return { error: r.error } as const;
  const chat = await getChat(r.m, (await ctx.params).id);
  if (!chat) return { error: NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 }) } as const;
  return { m: r.m, chat } as const;
}

/** Miembro con permiso para la acción, agencia con escritura (prueba vigente) e inmueble de su agencia. */
export async function memberAsset(ctx: { params: Promise<{ id: string }> }, key: ActionKey = "inmueble.ficha") {
  const user = await currentUser();
  if (!user) return { error: NextResponse.json({ error: "Inicia sesión." }, { status: 401 }) } as const;
  const m = await getMembership(user.id, user.email ?? null);
  if (!m) return { error: NextResponse.json({ error: "Tu usuario no pertenece a ninguna agencia." }, { status: 403 }) } as const;
  if (!agencyAccess(m.agency).writable) return { error: NextResponse.json({ error: TRIAL_OVER }, { status: 402 }) } as const;
  const id = (await ctx.params).id;
  const asset = await getAssetForMember(m, id);
  if (!asset) return { error: NextResponse.json({ error: "Inmueble no encontrado." }, { status: 404 }) } as const;
  const no = await permit(m, key, { entity: "inmueble", id });
  if (no) return { error: no } as const;
  return { m, asset } as const;
}

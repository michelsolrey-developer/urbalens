"use server";
import { requireMember } from "@/lib/agency/audit";
import { revalidatePath } from "next/cache";

import { markRead, savePrefs } from "@/lib/agency/notify";
import { ALL_KINDS, type NotifKind } from "@/lib/agency/notify-core";
import type { ActionState } from "./actions";

/** Guarda qué avisos quiere recibir la persona y cómo. */
export async function saveNotifPrefsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("avisos.preferencias", "/panel/ajustes/avisos");
  const kinds = fd.getAll("kinds").map(String).filter((k): k is NotifKind => (ALL_KINDS as string[]).includes(k));
  const scope = fd.get("scope") === "mios" ? "mios" : "agencia";
  const email = (["nunca", "diario", "semanal"] as const).find((x) => x === fd.get("email")) ?? "diario";
  try {
    await savePrefs(m.userId, { scope, kinds, email, quiet: fd.get("quiet") === "1" });
  } catch {
    return { error: "No se han podido guardar los ajustes. Inténtalo de nuevo." };
  }
  revalidatePath("/panel/ajustes", "layout");
  return { ok: true, message: "Ajustes de avisos guardados." };
}

/** Marca todos los avisos como leídos. */
export async function markAllReadAction() {
  const m = await requireMember("avisos.leidos", "/panel/avisos");
  await markRead(m.userId, "todos");
  revalidatePath("/panel/avisos");
}

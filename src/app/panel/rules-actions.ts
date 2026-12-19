"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/agency/audit";
import { isScope, saveRule } from "@/lib/agency/decision";
import type { ActionState } from "./actions";

/*
 * Ajustes › Reglas. Solo quien administra la agencia («reglas.editar») y queda en el registro. Pasa por saveRule,
 * la misma función que usa la herramienta «cambiar_regla» del agente de IA.
 */
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const PATH = "/panel/ajustes/reglas";

export async function saveRuleAction(_: ActionState, fd: FormData): Promise<ActionState> {
  try {
    const scope = str(fd, "scope");
    const action = str(fd, "action");
    if (!isScope(scope) || !/^[a-z_]{1,60}$/.test(action)) throw new Error("Esa acción no existe.");
    const m = await requireMember("reglas.editar", PATH, { entity: "regla", id: `${scope}.${action}` });
    const reset = str(fd, "defecto") === "1";
    await saveRule(m, scope, action, reset ? { reset } : {
      risk: str(fd, "risk") || null, mode: str(fd, "mode") || null,
      max_eur: fd.has("max_eur") ? str(fd, "max_eur") : null,
      from: str(fd, "from") || null, to: str(fd, "to") || null,
    });
    revalidatePath(PATH);
    revalidatePath("/panel/agentes", "layout");
    return { ok: true, message: reset ? "Regla devuelta a lo que propone Urbalens." : "Regla guardada." };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

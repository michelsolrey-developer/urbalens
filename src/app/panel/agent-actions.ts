"use server";
import { revalidatePath } from "next/cache";
import { requireMembership, type Membership } from "@/lib/agency/service";
import { decideRun, restoreVersion, saveInstructions, setAutonomy, setEnabled, trial } from "@/lib/agency/agents";
import type { ActionState } from "./actions";
import type { Autonomy } from "@/lib/agency/agents-core";

const PATH = "/panel/agentes/interesados";
const done = () => { revalidatePath(PATH); revalidatePath("/panel/agentes"); };
async function guard(fn: (m: Membership) => Promise<unknown>, ok?: string): Promise<ActionState> {
  const m = await requireMembership(PATH);
  try { await fn(m); done(); return { ok: true, message: ok }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

export async function saveInstructionsAction(_: ActionState, fd: FormData) {
  return guard((m) => saveInstructions(m, "interesados", String(fd.get("instructions") ?? "")), "Guardado. Revisa «Lo que ha entendido».");
}
export async function setAutonomyAction(fd: FormData) {
  await guard((m) => setAutonomy(m, "interesados", String(fd.get("action")), String(fd.get("value")) as Autonomy));
}
export async function toggleAgentAction(fd: FormData) {
  await guard((m) => setEnabled(m, "interesados", fd.get("on") === "1"));
}
export async function trialAction(): Promise<ActionState> {
  return guard((m) => trial(m), "Ensayo listo.");
}
export async function decideRunAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const draft = fd.get("draft");
  const st = String(fd.get("status"));
  return guard((m) => decideRun(m, String(fd.get("id")), st === "enviar" ? "enviar" : st === "enviada" ? "enviada" : "descartada", draft == null ? null : String(draft)), st === "enviar" ? "Enviado." : undefined);
}
export async function restoreVersionAction(fd: FormData) {
  await guard((m) => restoreVersion(m, "interesados", Number(fd.get("version"))));
}

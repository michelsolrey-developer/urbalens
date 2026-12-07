"use server";
import { auditMember, requireMember } from "@/lib/agency/audit";
import { revalidatePath } from "next/cache";
import { type Membership } from "@/lib/agency/service";
import type { ActionKey } from "@/lib/agency/audit-core";
import { cancelScheduled, decideRun, decideSuggestion, pauseAgents, proposeImprovements, restoreVersion, resumeAgents, saveInstructions, setAutonomous, setAutonomy, setEnabled, setSendSettings, trial } from "@/lib/agency/agents";
import type { ActionState } from "./actions";
import type { AgentKind, Autonomy } from "@/lib/agency/agents-core";
import { trialKind } from "@/lib/agency/agents-ops";
import { saveVisitSettings } from "@/lib/agency/visits";

const PATH = "/panel/agentes/interesados";
const KINDS: AgentKind[] = ["interesados", "documentacion", "anuncios", "seguimiento", "captacion"];
/** El agente del formulario (campo oculto «kind»); por defecto, el de interesados. */
const kindOf = (fd?: FormData | null): AgentKind => { const k = String(fd?.get("kind") ?? "interesados") as AgentKind; return KINDS.includes(k) ? k : "interesados"; };
const done = () => { revalidatePath("/panel/agentes", "layout"); };
async function guard(key: ActionKey, fn: (m: Membership) => Promise<unknown>, ok?: string): Promise<ActionState> {
  const m = await requireMember(key, PATH);
  try { await fn(m); done(); return { ok: true, message: ok }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

export async function saveInstructionsAction(_: ActionState, fd: FormData) {
  return guard("agente.instrucciones", (m) => saveInstructions(m, kindOf(fd), String(fd.get("instructions") ?? "")), "Guardado. Revisa «Lo que ha entendido».");
}
export async function setAutonomyAction(fd: FormData) {
  await guard("agente.autonomia", (m) => setAutonomy(m, kindOf(fd), String(fd.get("action")), String(fd.get("value")) as Autonomy));
}
export async function toggleAgentAction(fd: FormData) {
  await guard("agente.activar", (m) => setEnabled(m, kindOf(fd), fd.get("on") === "1"));
}
export async function trialAction(_?: ActionState, fd?: FormData): Promise<ActionState> {
  const kind = kindOf(fd);
  return guard("agente.probar", async (m) => { const n = kind === "interesados" ? await trial(m) : await trialKind(m, kind); if (!n && kind !== "interesados") throw new Error(kind === "documentacion" ? "Ahora mismo no habría que recordar nada: no hay enlaces de subida activos con documentos pendientes y un correo al que escribir." : "Ahora mismo no habría que hacer seguimiento a nadie: no hay visitas recientes ni interesados sin respuesta con correo."); }, "Ensayo listo.");
}
export async function decideRunAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const draft = fd.get("draft");
  const st = String(fd.get("status"));
  return guard("agente.decidir", (m) => decideRun(m, String(fd.get("id")), st === "enviar" ? "enviar" : st === "enviada" ? "enviada" : "descartada", draft == null ? null : String(draft)), st === "enviar" ? "Enviado." : undefined);
}
export async function restoreVersionAction(fd: FormData) {
  await guard("agente.version", (m) => restoreVersion(m, kindOf(fd), Number(fd.get("version"))));
}
export async function decideSuggestionAction(fd: FormData) {
  await guard("agente.sugerencia", (m) => decideSuggestion(m, String(fd.get("id")), fd.get("accept") === "1"));
}
export async function proposeImprovementsAction(): Promise<ActionState> {
  return guard("agente.mejoras", async (m) => { const n = await proposeImprovements(m.agency.id); if (!n) throw new Error("Aún no hay datos suficientes para proponer mejoras (hacen falta al menos 5 propuestas decididas) o no hay nada que mejorar."); }, "Hay mejoras nuevas.");
}
export async function saveVisitSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const days = fd.getAll("days").map(Number).filter((d) => d >= 1 && d <= 7);
  const n = (k: string, def: number) => { const v = Number(fd.get(k)); return Number.isFinite(v) && v > 0 ? Math.round(v) : def; };
  return guard("agente.visitas", (m) => saveVisitSettings(m, { days, start_time: String(fd.get("start") ?? "17:00").slice(0, 5), end_time: String(fd.get("end") ?? "20:00").slice(0, 5), slot_minutes: Math.min(120, Math.max(10, n("slot", 20))), max_per_day: Math.min(30, Math.max(1, n("max", 6))) }), "Horario guardado.");
}
/** Parar todos los agentes: cualquier persona del equipo puede hacerlo, en cualquier momento. */
export async function pauseAgentsAction() {
  const m = await requireMember("agente.pausar", "/panel");
  await auditMember(m, "agente.pausar");
  await pauseAgents(m.agency.id, m.userId, `Parados por ${m.email ?? "una persona del equipo"}.`);
  revalidatePath("/panel", "layout");
}
export async function resumeAgentsAction() {
  const m = await requireMember("agente.reanudar", "/panel");
  await resumeAgents(m);
  revalidatePath("/panel", "layout");
}
export async function setAutonomousAction(fd: FormData) {
  await guard("agente.autonomia", (m) => setAutonomous(m, fd.get("on") === "1"));
}
export async function setSendSettingsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard("agente.envios", (m) => setSendSettings(m, { undo_minutes: Number(fd.get("undo") ?? 5), send_from: String(fd.get("from") ?? "09:00").slice(0, 5), send_to: String(fd.get("to") ?? "21:00").slice(0, 5) }), "Guardado.");
}
export async function cancelScheduledAction(fd: FormData) {
  await guard("agente.cancelar_envio", (m) => cancelScheduled(m, String(fd.get("id"))));
}

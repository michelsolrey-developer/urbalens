"use server";
import { recordOutcome } from "@/lib/agency/decision";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/agency/audit";
import type { ActionKey } from "@/lib/agency/audit-core";
import {
  addParticipant, advanceOrder, approveMessage, askOwnerForQuote, createWorkOrder, discardMessage,
  postMessage, renewLink, revokeParticipant, setControl, setThreadStatus, undoMessage,
} from "@/lib/messaging/service";
import { runGestor } from "@/lib/messaging/gestor";
import { reviewOrderStep } from "@/lib/messaging/gestor-orders";
import type { Role } from "@/lib/messaging/messaging-core";
import type { WOAction } from "@/lib/messaging/workorder-core";
import type { ActionState } from "./actions";

/*
 * Acciones de la vista del caso. Cada una tiene su permiso (ACTIONS) y pasa por la misma función del servicio
 * que usa el agente de IA. El servicio vuelve a comprobar que todo es de la agencia.
 */

const UUID = /^[0-9a-f-]{36}$/i;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const id = (fd: FormData, k: string, what: string) => { const v = str(fd, k); if (!UUID.test(v)) throw new Error(`${what} no encontrado.`); return v; };
const ROLES: Role[] = ["inquilino", "propietario", "residente", "proveedor", "otro"];

async function run(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try { return (await fn()) ?? { ok: true }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}
const refresh = (threadId: string) => { revalidatePath(`/panel/bandeja/${threadId}`); revalidatePath("/panel/bandeja"); };
const at = (threadId: string) => `/panel/bandeja/${threadId}`;

/** Mensaje a una persona (por su carril) o nota interna (sin carril: solo la ve el equipo). */
export async function sendCaseMessageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const lane = str(fd, "lane");
    if (lane && !UUID.test(lane)) throw new Error("Esa persona no está en el caso.");
    const m = await requireMember(lane ? "conversacion.mensaje" : "conversacion.nota", at(thread), { entity: "conversacion", id: thread });
    const r = await postMessage(m, thread, { lane: lane || null, body: str(fd, "body") });
    refresh(thread);
    return { ok: true, message: lane ? (r.status === "en_cola" ? "Mensaje en camino." : "Mensaje enviado.") : "Nota guardada." };
  });
}

/** Aprobar (con el texto corregido si hace falta) o descartar un mensaje que esperaba revisión. */
export async function reviewMessageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const msg = id(fd, "message", "Mensaje");
    const m = await requireMember("mensaje.aprobar", at(thread), { entity: "mensaje", id: msg });
    if (str(fd, "decision") === "descartar") {
      const d = await discardMessage(m, msg);
      if (d.ai) await recordOutcome(m.agency.id, "gestor", "responder_libre", "descartada", { ref: msg, actor: m.userId });
      refresh(thread);
      return { ok: true, message: "Borrador descartado." };
    }
    const body = fd.has("body") ? str(fd, "body") : undefined;
    const r = await approveMessage(m, msg, body);
    if (r.ai) await recordOutcome(m.agency.id, "gestor", "responder_libre", r.changed ? "corregida" : "tal_cual", { ref: msg, actor: m.userId });
    refresh(thread);
    return { ok: true, message: "Aprobado y enviado." };
  });
}

/** Añadir a alguien al caso. Devuelve su enlace seguro una sola vez. */
export async function addCasePersonAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const role = str(fd, "role") as Role;
    if (!ROLES.includes(role)) throw new Error("Elige qué papel tiene en el caso.");
    const name = str(fd, "name");
    if (!name || name.length > 160) throw new Error("Escribe su nombre (máximo 160 caracteres).");
    const email = str(fd, "email");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Revisa el correo: no parece válido.");
    const m = await requireMember("conversacion.participante", at(thread), { entity: "conversacion", id: thread });
    const r = await addParticipant(m, thread, { role, name, phone: str(fd, "phone") || null, email: email || null });
    refresh(thread);
    return { ok: true, message: r.link ? `${r.participant.display_name} ya está en el caso.` : `${r.participant.display_name} ya estaba en el caso.`, data: { link: r.link } };
  });
}

/** Nuevo enlace para alguien (el anterior deja de funcionar) o quitarle el acceso. */
export async function casePersonAccessAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const person = id(fd, "participant", "Participante");
    if (str(fd, "do") === "quitar") {
      const m = await requireMember("conversacion.quitar", at(thread), { entity: "participante", id: person });
      await revokeParticipant(m, person);
      refresh(thread);
      return { ok: true, message: "Ya no tiene acceso al caso." };
    }
    const m = await requireMember("conversacion.participante", at(thread), { entity: "participante", id: person });
    const link = await renewLink(m, person);
    refresh(thread);
    return { ok: true, message: "Enlace nuevo creado. El anterior ya no funciona.", data: { link } };
  });
}

export async function caseStatusAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const status = str(fd, "status") === "cerrada" ? "cerrada" : "abierta";
    const m = await requireMember("conversacion.estado", at(thread), { entity: "conversacion", id: thread });
    await setThreadStatus(m, thread, status);
    refresh(thread);
    return { ok: true, message: status === "cerrada" ? "Caso cerrado." : "Caso reabierto." };
  });
}

/** Encargar el trabajo de la incidencia a un proveedor. */
export async function createCaseOrderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const incident = id(fd, "incident", "Incidencia");
    const supplier = id(fd, "supplier", "Proveedor");
    const m = await requireMember("orden.crear", at(thread), { entity: "incidencia", id: incident });
    const r = await createWorkOrder(m, incident, {
      supplierId: supplier, description: str(fd, "description"), accessNotes: str(fd, "access") || null,
      needsQuote: str(fd, "quote") === "1", send: str(fd, "send") !== "0",
    });
    refresh(thread);
    return { ok: true, message: str(fd, "send") !== "0" ? "Trabajo encargado y enviado al proveedor." : "Orden guardada como borrador.", data: { link: r.supplierLink } };
  });
}

/** Pasos de la orden que el gestor da desde el caso sin datos extra. Cada uno con su permiso. */
const ORDER_KEY: Partial<Record<WOAction, ActionKey>> = {
  enviar: "orden.avanzar", aceptar: "orden.avanzar", rechazar: "orden.avanzar", verificar: "orden.avanzar", no_resuelto: "orden.avanzar",
  aprobar: "orden.aprobar", cancelar: "orden.cancelar",
};
const ORDER_DONE: Partial<Record<WOAction, string>> = {
  enviar: "Orden enviada al proveedor.", aceptar: "Marcado como aceptado.", rechazar: "Marcado como rechazado.", aprobar: "Presupuesto aprobado. Se ha avisado al proveedor.",
  verificar: "Trabajo comprobado: caso resuelto.", no_resuelto: "Se ha pedido al proveedor que vuelva.", cancelar: "Orden cancelada.",
};

export async function caseOrderAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const order = id(fd, "order", "Orden");
    const action = str(fd, "action");
    if (action === "propietario") {
      const m = await requireMember("orden.propietario", at(thread), { entity: "orden", id: order });
      await askOwnerForQuote(m, order);
      refresh(thread);
      return { ok: true, message: "Presupuesto enviado al propietario para que decida." };
    }
    const key = ORDER_KEY[action as WOAction];
    if (!key) throw new Error("Ese paso no se puede dar desde aquí.");
    const m = await requireMember(key, at(thread), { entity: "orden", id: order });
    const note = str(fd, "note").slice(0, 600) || null;
    await advanceOrder({ kind: "equipo", m }, order, action as WOAction, { note });
    refresh(thread);
    return { ok: true, message: ORDER_DONE[action as WOAction] };
  });
}

/** Deshacer lo que el Gestor IA ha enviado solo, mientras no ha salido: vuelve a borrador por aprobar. */
export async function undoMessageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const msg = id(fd, "message", "Mensaje");
    const m = await requireMember("mensaje.deshacer", at(thread), { entity: "mensaje", id: msg });
    await undoMessage(m, msg);
    refresh(thread);
    return { ok: true, message: "Deshecho. Ha vuelto a borrador: corrígelo o descártalo." };
  });
}

/** Tomar el control del caso (el Gestor IA deja de actuar) o devolvérselo. */
export async function caseControlAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const take = str(fd, "take") === "1";
    const m = await requireMember("conversacion.control", at(thread), { entity: "conversacion", id: thread });
    await setControl(m, thread, take);
    refresh(thread);
    return { ok: true, message: take ? "Lo llevas tú: el Gestor IA no actuará en este caso." : "El Gestor IA vuelve a llevar el caso." };
  });
}

/** Pedir al Gestor IA que prepare la respuesta al último mensaje. Siempre queda para revisar. */
export async function prepareReplyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const m = await requireMember("conversacion.gestor", at(thread), { entity: "conversacion", id: thread });
    const r = await runGestor(m.agency.id, thread, { manual: true, actor: m.userId });
    refresh(thread);
    if (r.order) return r.result === "persona" ? { ok: true, message: "El mensaje pide un paso del trabajo, pero lo decide una persona: te deja una nota con el motivo." }
      : r.result === "aplicado" ? { ok: true, message: "Hecho: el Gestor IA ha movido la orden de trabajo." }
      : { ok: true, message: "El Gestor IA propone un paso en la orden: confírmalo en «Trabajo»." };
    return r.result === "propuesta" ? { ok: true, message: "Respuesta preparada: revísala y apruébala." }
      : r.result === "persona" ? { ok: true, message: "El Gestor IA no responde a esto: te deja una nota con el motivo." }
      : r.result === "nada" ? { ok: true, message: "No hace falta responder: era un mensaje de cortesía." }
      : r.result === "ya_respondido" ? { error: "Ese mensaje ya tiene respuesta." }
      : { error: "No hay ningún mensaje al que responder en este caso." };
  });
}

/** Confirmar, descartar o deshacer el paso que el Gestor IA dejó en una orden de trabajo. */
export async function orderStepAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const thread = id(fd, "thread", "Caso");
    const order = id(fd, "order", "Orden");
    const d = str(fd, "decision");
    if (d !== "confirmar" && d !== "descartar" && d !== "deshacer") throw new Error("Elige confirmar, descartar o deshacer.");
    const m = await requireMember("orden.paso_ia", at(thread), { entity: "orden", id: order });
    const message = await reviewOrderStep(m, order, d);
    refresh(thread);
    return { ok: true, message };
  });
}

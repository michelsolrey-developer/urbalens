import { NextResponse } from "next/server";
import { z } from "zod";
import { member } from "@/lib/agency/api-auth";
import { audit } from "@/lib/agency/audit-log";
import { AI_ACTION } from "@/lib/agency/audit-core";
import { agencyAccess } from "@/lib/accounts-core";
import { TRIAL_OVER } from "@/lib/agency/service";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAgentChat, type AgentMessage } from "@/lib/ai/agent";
import { executeAction } from "@/lib/agency/agent-tools";
import { decisionNote, rejectionMessage } from "@/lib/agency/agent-core";
import { getLang } from "@/i18n/server";
import { recordOutcome, sameAsProposed } from "@/lib/agency/decision";

const Body = z.object({
  action_id: z.string().min(1).max(40),
  decision: z.enum(["confirmar", "descartar"]),
  input: z.record(z.string(), z.unknown()).optional(),
  force: z.boolean().optional(),
  use_contact_id: z.string().uuid().optional().nullable(),
});

/** La persona confirma (con sus cambios) o descarta una propuesta del agente. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const r = await member("agente.confirmar");
  if ("error" in r) return r.error;
  if (!agencyAccess(r.m.agency).writable) return NextResponse.json({ error: TRIAL_OVER }, { status: 402 });
  const chat = await getAgentChat(r.m, (await ctx.params).id);
  if (!chat) return NextResponse.json({ error: "Conversación no encontrada." }, { status: 404 });
  const parsed = Body.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Petición no válida." }, { status: 400 });
  const b = parsed.data;
  const action = chat.actions.find((a) => a.id === b.action_id);
  if (!action) return NextResponse.json({ error: "Propuesta no encontrada." }, { status: 404 });
  if (action.status === "hecha" || action.status === "descartada") return NextResponse.json({ action });

  const now = new Date().toISOString();
  let next = { ...action, decided_at: now };
  if (b.decision === "descartar") next = { ...next, status: "descartada", result: null };
  else {
    const input = b.input ?? action.input;
    const done = await executeAction(r.m, { ...action, input }, input, { force: b.force, useContactId: b.use_contact_id });
    next = { ...next, input, status: done.status, result: done.result };
    if (done.status === "hecha") await audit({ agencyId: r.m.agency.id, actor: "ia", userId: r.m.userId, role: r.m.role, action: "ia.accion", label: AI_ACTION[action.type] ?? action.type, entity: "chat", entityId: chat.id, via: "agente" });
  }

  // Cómo acabó la propuesta: cuenta para que la autonomía se gane (o se pierda).
  if (next.status === "descartada") await recordOutcome(r.m.agency.id, "asistente", action.type, "descartada", { ref: action.id, actor: r.m.userId });
  else if (next.status === "hecha") await recordOutcome(r.m.agency.id, "asistente", action.type, sameAsProposed(next.input, action.input) ? "tal_cual" : "corregida", { ref: action.id, actor: r.m.userId });

  const actions = chat.actions.map((a) => (a.id === action.id ? next : a));
  // La decisión entra en el historial para que el agente la tenga en cuenta en el siguiente mensaje.
  const messages: AgentMessage[] = next.status === "pendiente" ? chat.messages : [...chat.messages, { role: "user" as const, text: decisionNote(next), at: now, note: true }];
  // Si el lector ha rechazado documentos, el asistente lo explica en el chat (sin esperar a otra pregunta).
  const message = rejectionMessage(next, await getLang());
  if (message) messages.push({ role: "assistant", text: message, at: now });
  await createAdminClient().from("agency_chats").update({ actions, messages, updated_at: now }).eq("agency_id", r.m.agency.id).eq("id", chat.id);
  return NextResponse.json({ action: next, message: message ? { text: message, at: now } : null });
}

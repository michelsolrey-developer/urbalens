import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { AGENT_SYSTEM, CODE_MODE_SYSTEM, codeModeTools, fromCode, attachmentsText, resolveFiling, TOOL_LABEL, TOOL_LABEL_EN, type Attachment, WRITE_TOOLS, clip, parseInput, proposalResult, toolDefinitions, type ActionType, type AgentAction, type ToolName } from "@/lib/agency/agent-core";
import { runReadTool } from "@/lib/agency/agent-tools";
import type { Membership } from "@/lib/agency/service";
import { answerIn } from "./lang";
import { locale, type Lang } from "@/i18n/core";

/** Mensaje guardado de una conversación con el agente. «note» son avisos del sistema (decisiones sobre propuestas). */
export type AgentMessage = { role: "user" | "assistant"; text: string; at: string; actions?: string[]; note?: boolean; attachments?: Attachment[] };
export type AgentChat = { id: string; query: string; messages: AgentMessage[]; actions: AgentAction[]; updated_at: string };

const MAX_STEPS = 8;      // vueltas del modelo con herramientas por respuesta
const MAX_CODE_CALLS = 60; // llamadas desde un guion por respuesta (modo código)
const MAX_SAVED = 60;     // mensajes guardados por conversación
const HISTORY = 30;       // mensajes que se reenvían al modelo

export async function getAgentChat(m: Membership, id: string): Promise<AgentChat | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient().from("agency_chats").select("id, query, messages, actions, updated_at").eq("id", id).eq("agency_id", m.agency.id).eq("user_id", m.userId).eq("kind", "agente").maybeSingle();
  return (data as AgentChat | null) ?? null;
}

export async function createAgentChat(m: Membership, first: string): Promise<AgentChat> {
  const { data, error } = await createAdminClient().from("agency_chats").insert({ agency_id: m.agency.id, user_id: m.userId, kind: "agente", query: clip(first, 120) ?? "Conversación" }).select("id, query, messages, actions, updated_at").single();
  if (error) throw new Error(error.message);
  return data as AgentChat;
}

/** Historial para el modelo: solo texto. Las notas del sistema van como mensaje del usuario, marcadas. */
function history(msgs: AgentMessage[]): Anthropic.Beta.BetaMessageParam[] {
  const out: Anthropic.Beta.BetaMessageParam[] = [];
  for (const x of msgs.slice(-HISTORY)) {
    const text = (x.text.trim() + (x.role === "user" ? attachmentsText(x.attachments) : "")).trim() || (x.role === "assistant" ? "(He preparado una propuesta para confirmar.)" : "");
    if (!text) continue;
    out.push({ role: x.note ? "user" : x.role, content: text });
  }
  while (out.length && out[0].role !== "user") out.shift();
  return out;
}

const newId = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`).slice(0, 8);

/**
 * Una respuesta del agente en streaming NDJSON:
 *   {"t":"text","d":"…"}  texto según se genera
 *   {"t":"tool","d":"Buscando en las oportunidades"}  qué está consultando
 *   {"t":"action","action":{…}}  propuesta para confirmar
 *   {"t":"done"}
 * Al terminar guarda la pregunta, la respuesta y las propuestas.
 */
export function agentStream(m: Membership, chat: AgentChat, question: string, lang: Lang = "es", attachments: Attachment[] = []): ReadableStream<Uint8Array> {
  const allAttachments = [...chat.messages.flatMap((x) => x.attachments ?? []), ...attachments];
  const client = new Anthropic({ apiKey: env.anthropicKey() });
  const codeMode = env.agentCodeMode();
  const tools = (codeMode ? codeModeTools(toolDefinitions()) : toolDefinitions()) as Anthropic.Beta.BetaToolUnion[];
  const today = new Date().toLocaleDateString(locale(lang), { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Madrid" });
  const messages: Anthropic.Beta.BetaMessageParam[] = [...history(chat.messages), { role: "user", content: `${question}${attachmentsText(attachments)}\n\n(Hoy es ${today}. Agencia: ${m.agency.name}.)` }];
  const enc = new TextEncoder();
  let abort: (() => void) | null = null;

  return new ReadableStream<Uint8Array>({
    async start(ctrl) {
      const send = (o: unknown) => ctrl.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
      let text = "";
      const actions: AgentAction[] = [];
      let jsonRetries = 0;
      let finished = false;
      let container: string | undefined;
      const t0 = Date.now();
      const stats = { requests: 0, steps: 0, directCalls: 0, codeCalls: 0, scripts: 0, inTok: 0, outTok: 0, cacheTok: 0 };
      try {
        for (let step = 0; step < MAX_STEPS && stats.codeCalls <= MAX_CODE_CALLS;) {
          const stream = client.beta.messages.stream({
            model: env.anthropicModel(),
            max_tokens: 16000,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            output_config: { effort: "medium" },
            system: [{ type: "text", text: AGENT_SYSTEM + (codeMode ? CODE_MODE_SYSTEM : "") + answerIn(lang), cache_control: { type: "ephemeral" } }],
            tools,
            messages,
            ...(container ? { container } : {}),
          });
          abort = () => stream.abort();
          stats.requests++;
          stream.on("text", (d) => { text += d; send({ t: "text", d }); });
          if (codeMode) stream.on("streamEvent", (e) => {
            if (e.type === "content_block_start" && e.content_block.type === "server_tool_use") { stats.scripts++; send({ t: "tool", d: lang === "en" ? "Running several lookups at once" : "Haciendo varias consultas de una vez" }); }
          });
          let msg: Anthropic.Beta.BetaMessage;
          try {
            msg = await stream.finalMessage();
            jsonRetries = 0;
          } catch (e) {
            // Solo se reintenta una entrada de herramienta ilegible; los errores de la API se propagan.
            if (e instanceof Anthropic.APIError || jsonRetries++ >= 2) throw e;
            continue;
          }
          stats.inTok += msg.usage.input_tokens; stats.outTok += msg.usage.output_tokens; stats.cacheTok += msg.usage.cache_read_input_tokens ?? 0;
          if (msg.container?.id) container = msg.container.id;
          if (msg.stop_reason === "refusal") { const n = lang === "en" ? "\n\nI can't help with this. Try asking in a different way." : "\n\nNo puedo ayudarte con esto. Prueba a plantearlo de otra manera."; text += n; send({ t: "text", d: n }); finished = true; break; }
          const uses = msg.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
          if (msg.stop_reason === "pause_turn") { messages.push({ role: "assistant", content: msg.content }); step++; continue; }
          if (!uses.length) { finished = true; break; }
          // Una pausa solo por llamadas de un guion no es una vuelta del modelo: el guion sigue donde estaba.
          const direct = uses.filter((u) => !fromCode(u));
          stats.directCalls += direct.length; stats.codeCalls += uses.length - direct.length;
          if (direct.length) { step++; stats.steps++; }
          if (msg.stop_reason === "max_tokens") throw new Error("La respuesta se ha cortado.");
          messages.push({ role: "assistant", content: msg.content });

          if (text && !/\n$/.test(text)) { text += "\n\n"; send({ t: "text", d: "\n\n" }); }
          const results = await Promise.all(uses.map(async (u): Promise<Anthropic.Beta.BetaToolResultBlockParam> => {
            const name = u.name as ToolName;
            if (!fromCode(u)) send({ t: "tool", d: (lang === "en" ? TOOL_LABEL_EN[name] : TOOL_LABEL[name]) ?? (lang === "en" ? "Checking" : "Consultando") });
            // Una propuesta nunca sale de un guion: la persona tiene que verla y confirmarla.
            if (WRITE_TOOLS.has(name) && fromCode(u)) return { type: "tool_result", tool_use_id: u.id, is_error: true, content: "Error: esta herramienta solo se puede llamar directamente, no desde el guion." };
            if (WRITE_TOOLS.has(name)) {
              const p = parseInput(name, u.input);
              if (!p.ok) return { type: "tool_result", tool_use_id: u.id, is_error: true, content: `Entrada no válida: ${p.error}` };
              let input = p.data as Record<string, unknown>;
              if (name === "archivar_archivos") {
                const f = resolveFiling(p.data as Parameters<typeof resolveFiling>[0], allAttachments);
                if (!f.ok) return { type: "tool_result", tool_use_id: u.id, is_error: true, content: f.error };
                input = f.input;
              }
              const a: AgentAction = { id: newId(), type: name as ActionType, input, status: "pendiente", created_at: new Date().toISOString() };
              actions.push(a);
              send({ t: "action", action: a });
              return { type: "tool_result", tool_use_id: u.id, content: proposalResult(a.id) };
            }
            const r = await runReadTool(m, name, u.input);
            return { type: "tool_result", tool_use_id: u.id, content: r.content, ...(r.isError ? { is_error: true } : {}) };
          }));
          messages.push({ role: "user", content: results });
        }
        if (!finished) { const n = "\n\nHe hecho muchas consultas seguidas y me he detenido aquí. Dime si sigo o concreta un poco más la petición."; text += n; send({ t: "text", d: n }); }
      } catch (e) {
        console.error("agent stream", e);
        stats.steps = -Math.abs(stats.steps); // marca de respuesta fallida en la medición
        const n = text ? "\n\n(La respuesta se ha cortado. Vuelve a preguntar.)" : "No he podido responder ahora mismo. Vuelve a intentarlo en unos segundos.";
        text += n;
        send({ t: "text", d: n });
      }
      try {
        const at = new Date().toISOString();
        const next: AgentMessage[] = [...chat.messages, { role: "user" as const, text: question, at, ...(attachments.length ? { attachments } : {}) }, { role: "assistant" as const, text: text.trim(), at, ...(actions.length ? { actions: actions.map((a) => a.id) } : {}) }].slice(-MAX_SAVED);
        await createAdminClient().from("agency_chats").update({ messages: next, actions: [...chat.actions, ...actions].slice(-200), updated_at: at }).eq("agency_id", m.agency.id).eq("id", chat.id);
      } catch (e) { console.error("agent save", e); }
      // Medición para comparar el modo código con el normal (Vercel → Logs, buscar «agent timing»).
      console.info("agent timing", JSON.stringify({ mode: codeMode ? "code" : "direct", ms: Date.now() - t0, finished, ...stats }));
      send({ t: "done" });
      ctrl.close();
    },
    cancel() { abort?.(); },
  });
}

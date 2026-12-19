import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { env } from "@/lib/env";
import { modelFor, retryOnFull, type Tier } from "./claude-core";
export { modelFor, type Tier } from "./claude-core";

/** Instrucciones fijas en caché cuando se repiten mucho (el Gestor IA): se pagan una vez cada pocos minutos. */
export const systemBlocks = (system: string, cache?: boolean): Anthropic.Beta.BetaTextBlockParam[] =>
  [{ type: "text", text: system, ...(cache ? { cache_control: { type: "ephemeral" as const } } : {}) }];

/**
 * Llamada común a los agentes de IA de Urbalens. Streaming con mensaje final (evita cortes en
 * respuestas largas) y modelo de respaldo si el principal se niega a responder.
 */
export async function askClaude(opts: { system: string; prompt: string; maxTokens?: number; effort?: "low" | "medium" | "high"; tier?: Tier; cache?: boolean }): Promise<string> {
  const client = new Anthropic({ apiKey: env.anthropicKey() });
  const run = async (tier: Tier) => {
    const stream = client.beta.messages.stream({
      model: modelFor(tier),
      max_tokens: opts.maxTokens ?? 16000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: opts.effort ?? "medium" },
      system: systemBlocks(opts.system, opts.cache),
      messages: [{ role: "user", content: opts.prompt }],
    });
    return stream.finalMessage();
  };
  let msg;
  try { msg = await run(opts.tier ?? "completo"); }
  catch (e) {
    if (!retryOnFull(opts.tier, e)) throw e;
    console.error("modelo rápido rechazado, se usa el completo", (e as Error).message?.slice(0, 200));
    msg = await run("completo");
  }
  if (msg.stop_reason === "refusal") throw new Error("El agente no ha podido completar esta tarea. Revisa los datos e inténtalo de nuevo.");
  return msg.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
}

/** Extrae el primer objeto JSON de la respuesta. */
export function parseJsonObject(out: string): Record<string, unknown> {
  const start = out.indexOf("{"), end = out.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("El agente no ha devuelto un resultado válido. Vuelve a intentarlo.");
  return JSON.parse(out.slice(start, end + 1));
}

/** Igual que askClaude, pero con documentos o imágenes en el mensaje (PDF en base64, fotos). */
export async function askClaudeWith(opts: { system: string; content: Anthropic.Beta.BetaContentBlockParam[]; maxTokens?: number; effort?: "low" | "medium" | "high" }): Promise<string> {
  const client = new Anthropic({ apiKey: env.anthropicKey() });
  const stream = client.beta.messages.stream({
    model: env.anthropicModel(),
    max_tokens: opts.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: opts.effort ?? "medium" },
    system: opts.system,
    messages: [{ role: "user", content: opts.content }],
  });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw new Error("El agente no ha podido leer este archivo.");
  return msg.content.map((b) => (b.type === "text" ? b.text : "")).join("").trim();
}

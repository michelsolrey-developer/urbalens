import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { buildContext, type ChatMessage } from "@/lib/agency/assistant-core";
import type { ReportSections, ReportSummary } from "@/lib/report/types";
import { answerIn } from "./lang";
import type { Lang } from "@/i18n/core";

/** Expediente compacto del informe para el modelo. */
export async function reportContext(reportId: string): Promise<string> {
  const db = createAdminClient();
  const { data: rep } = await db.from("reports").select("sections, summary, property_id").eq("id", reportId).single();
  if (!rep) throw new Error("Informe no encontrado.");
  const { data: prop } = await db.from("properties").select("address, ref_catastral, built_m2, year_built, floor, door, use").eq("id", rep.property_id).single();
  if (!prop) throw new Error("Inmueble no encontrado.");
  return buildContext(prop, rep.sections as ReportSections, rep.summary as ReportSummary | null);
}

/**
 * Responde en streaming de texto con los datos del informe. El expediente va en el sistema (cacheado),
 * así que las preguntas siguientes de la misma conversación cuestan poco. Al terminar llama a onDone
 * con el texto completo para guardarlo.
 */
export async function streamReportAnswer(opts: { reportId: string; system: string; history: ChatMessage[]; question: string; onDone: (text: string, ok: boolean) => Promise<void>; lang?: Lang }): Promise<ReadableStream<Uint8Array>> {
  const context = await reportContext(opts.reportId);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...opts.history.slice(-20).map((h) => ({ role: h.role, content: h.text })),
    { role: "user", content: opts.question },
  ];
  const client = new Anthropic({ apiKey: env.anthropicKey() });
  const stream = client.beta.messages.stream({
    model: env.anthropicModel(),
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    system: [
      { type: "text", text: opts.system + answerIn(opts.lang ?? "es") },
      { type: "text", text: `<expediente>\n${context}\n</expediente>`, cache_control: { type: "ephemeral" } },
    ],
    messages,
  });

  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(ctrl) {
      let text = "";
      let ok = true;
      try {
        for await (const ev of stream) {
          if (ev.type === "content_block_delta" && ev.delta.type === "text_delta") {
            text += ev.delta.text;
            ctrl.enqueue(enc.encode(ev.delta.text));
          }
        }
        const final = await stream.finalMessage();
        if (final.stop_reason === "refusal") {
          const note = "\n\nNo puedo responder a esta pregunta. Prueba a formularla de otra manera.";
          text += note;
          ctrl.enqueue(enc.encode(note));
        }
      } catch (e) {
        console.error("report chat stream", e);
        ok = false;
        const note = text ? "\n\n(La respuesta se ha cortado. Vuelve a preguntar.)" : "No he podido responder ahora mismo. Vuelve a intentarlo en unos segundos.";
        text += note;
        ctrl.enqueue(enc.encode(note));
      }
      await opts.onDone(text.trim(), ok).catch((e) => console.error("report chat save", e));
      ctrl.close();
    },
    cancel() { stream.abort(); },
  });
}

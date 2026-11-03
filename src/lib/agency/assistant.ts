import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { createAdminClient } from "@/lib/supabase/admin";
import { env } from "@/lib/env";
import { createReport, resolveProperty } from "@/lib/report/build";
import type { ReportSections, ReportSummary } from "@/lib/report/types";
import { buildContext, isValidChoice, operationFromReport, SYSTEM_PROMPT, toCandidates, type Candidate, type ChatMessage } from "./assistant-core";
import { addAssets, recomputeAlerts, type Membership } from "./service";

/**
 * Asistente del panel. Tres pasos:
 *  1. El agente escribe la dirección y buscamos la finca y sus inmuebles en el Catastro.
 *  2. El agente valida la referencia catastral de la vivienda; solo entonces generamos el informe.
 *  3. Preguntas libres, que el modelo responde únicamente con los datos de ese informe.
 */

export type Chat = {
  id: string;
  query: string;
  parcel_ref: string | null;
  address: string | null;
  candidates: Candidate[];
  suggested_ref: string | null;
  ref_catastral: string | null;
  verified_at: string | null;
  report_id: string | null;
  asset_id: string | null;
  messages: ChatMessage[];
  created_at: string;
  updated_at: string;
};

const COLS = "id, query, parcel_ref, address, candidates, suggested_ref, ref_catastral, verified_at, report_id, asset_id, messages, created_at, updated_at";
const MAX_TURNS = 40; // mensajes guardados por conversación

export async function listChats(m: Membership, limit = 12) {
  const db = createAdminClient();
  const { data } = await db.from("agency_chats").select("id, query, address, ref_catastral, verified_at, updated_at").eq("agency_id", m.agency.id).eq("user_id", m.userId).order("updated_at", { ascending: false }).limit(limit);
  return data ?? [];
}

export async function getChat(m: Membership, id: string): Promise<Chat | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const db = createAdminClient();
  const { data } = await db.from("agency_chats").select(COLS).eq("id", id).eq("agency_id", m.agency.id).eq("user_id", m.userId).maybeSingle();
  return (data as Chat | null) ?? null;
}

/** Paso 1: dirección o referencia → finca y viviendas candidatas. Aún no hay vivienda fijada. */
export async function startChat(m: Membership, query: string): Promise<Chat> {
  const p = await resolveProperty({ query, kind: "compra" });
  const candidates = toCandidates(p.units.length ? p.units : p.unit ? [p.unit] : []);
  const db = createAdminClient();
  const { data, error } = await db.from("agency_chats").insert({
    agency_id: m.agency.id,
    user_id: m.userId,
    query,
    parcel_ref: p.parcelRef,
    address: p.address,
    candidates,
    suggested_ref: p.unit?.ref ?? (candidates.length === 1 ? candidates[0].ref : null),
  }).select(COLS).single();
  if (error) throw new Error(error.message);
  return data as Chat;
}

/** Paso 2: el agente confirma la referencia catastral. Generamos el informe de esa vivienda. */
export async function verifyChat(m: Membership, chat: Chat, ref: string, kind: "compra" | "alquiler") {
  const r = ref.replace(/\s/g, "").toUpperCase();
  if (!isValidChoice(r, chat.candidates, chat.parcel_ref)) throw new Error("Esa referencia no corresponde a la finca encontrada.");
  const rep = await createReport({ query: r, kind }, m.userId);
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { data, error } = await db.from("agency_chats").update({ ref_catastral: r, verified_at: now, report_id: rep.id, updated_at: now }).eq("id", chat.id).select(COLS).single();
  if (error) throw new Error(error.message);
  return data as Chat;
}

async function loadContext(reportId: string) {
  const db = createAdminClient();
  const { data: rep } = await db.from("reports").select("sections, summary, property_id").eq("id", reportId).single();
  if (!rep) throw new Error("Informe no encontrado.");
  const { data: prop } = await db.from("properties").select("address, ref_catastral, built_m2, year_built, floor, door, use").eq("id", rep.property_id).single();
  if (!prop) throw new Error("Inmueble no encontrado.");
  return { context: buildContext(prop, rep.sections as ReportSections, rep.summary as ReportSummary | null), summary: rep.summary as ReportSummary | null };
}

export async function reportSummary(reportId: string) {
  const db = createAdminClient();
  const { data } = await db.from("reports").select("summary").eq("id", reportId).maybeSingle();
  return (data?.summary as ReportSummary | null) ?? null;
}

/** Paso 3: respuesta en streaming de texto. Al terminar se guardan la pregunta y la respuesta. */
export async function answerStream(chat: Chat, question: string): Promise<ReadableStream<Uint8Array>> {
  if (!chat.verified_at || !chat.report_id) throw new Error("Valida primero la referencia catastral de la vivienda.");
  const { context } = await loadContext(chat.report_id);
  const history = chat.messages.slice(-20);
  const messages: Anthropic.Beta.BetaMessageParam[] = [
    ...history.map((h) => ({ role: h.role, content: h.text })),
    { role: "user", content: question },
  ];

  const client = new Anthropic({ apiKey: env.anthropicKey() });
  const stream = client.beta.messages.stream({
    model: env.anthropicModel(),
    max_tokens: 8000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "medium" },
    // El expediente no cambia en toda la conversación: va en el sistema y se cachea.
    system: [
      { type: "text", text: SYSTEM_PROMPT },
      { type: "text", text: `<expediente>\n${context}\n</expediente>`, cache_control: { type: "ephemeral" } },
    ],
    messages,
  });

  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(ctrl) {
      let text = "";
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
        console.error("assistant stream", e);
        const note = text ? "\n\n(La respuesta se ha cortado. Vuelve a preguntar.)" : "No he podido responder ahora mismo. Vuelve a intentarlo en unos segundos.";
        text += note;
        ctrl.enqueue(enc.encode(note));
      }
      const at = new Date().toISOString();
      const next: ChatMessage[] = [...chat.messages, { role: "user" as const, text: question, at }, { role: "assistant" as const, text: text.trim(), at }].slice(-MAX_TURNS);
      await createAdminClient().from("agency_chats").update({ messages: next, updated_at: at }).eq("id", chat.id);
      ctrl.close();
    },
    cancel() { stream.abort(); },
  });
}

/** Añade la vivienda validada a la cartera de la agencia con el informe ya generado. */
export async function addChatToPortfolio(m: Membership, chat: Chat) {
  if (chat.asset_id) return chat.asset_id;
  if (!chat.verified_at || !chat.report_id || !chat.ref_catastral) throw new Error("Valida primero la referencia catastral de la vivienda.");
  const db = createAdminClient();
  // La operación es la que eligió el agente al confirmar la vivienda (queda en el informe).
  const { data: rep } = await db.from("reports").select("property_id, kind, input").eq("id", chat.report_id).single();
  const operation = operationFromReport(rep);
  const { ids } = await addAssets(m.agency.id, [{ address: chat.address, ref_catastral: chat.ref_catastral, operation }], { source: "asistente", agentId: m.userId });
  const assetId = ids[0];
  await db.from("agency_assets").update({ report_id: chat.report_id, property_id: rep?.property_id ?? null, report_status: "listo", updated_at: new Date().toISOString() }).eq("id", assetId);
  await recomputeAlerts(assetId);
  await db.from("agency_chats").update({ asset_id: assetId, updated_at: new Date().toISOString() }).eq("id", chat.id);
  return assetId;
}

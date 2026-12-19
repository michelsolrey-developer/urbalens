import "server-only";
/**
 * Agentes de la agencia: configuración (instrucciones, reglas entendidas, autonomía), versiones, ensayo y
 * propuestas que la agencia aprueba. Hoy, el agente de interesados.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import { askClaude } from "@/lib/ai/claude";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { actionsFor, UNDERSTAND_BY_KIND, MAX_SEND_FAILURES, effectiveAutonomy, nextSendTime, wantsNoContact, DEFAULT_INSTRUCTIONS, DRAFT_SYSTEM, RulesSchema, SUGGEST_SYSTEM, SuggestionSchema, UNDERSTAND_SYSTEM, summarizeOutcomes, type OutcomeLead, type OutcomeRun, decideWithDocs, defaultAutonomy, incomesFrom, protectedCriteria, type AgentKind, type Autonomy, type LeadContext, type LeadDoc, type Rules } from "./agents-core";
import { canManage, type Membership } from "./service";
import { visitLink } from "./visits";
import { madridParts } from "@/lib/time";
import { agentSpec, UNDO_BY_RISK } from "./decision-core";

/** Minutos para deshacer un envío automático de un agente según el riesgo de la acción. `medium`: el de la agencia. */
export function undoForAction(kind: AgentKind, action: string, medium: number) {
  const a = actionsFor(kind).find((x) => x.key === action);
  const risk = a ? agentSpec(a).risk : "medio";
  return risk === "bajo" ? 0 : risk === "alto" ? Math.max(medium, UNDO_BY_RISK.alto) : medium;
}

export type Agent = { id: string | null; kind: AgentKind; enabled: boolean; instructions: string; rules: Rules; autonomy: Record<string, Autonomy>; version: number; updated_at: string | null; updated_by: string | null; autonomous: boolean; undo_minutes: number; send_from: string; send_to: string };
export type Run = { id: string; agent_kind: string; agent_version: number; lead_id: string | null; contact_id: string | null; asset_id: string | null; action: string; decision: string; draft: string | null; status: string; created_at: string; decided_at: string | null; scheduled_send_at: string | null; recipient?: string | null; agency_contacts?: { full_name: string } | null; agency_assets?: { address: string | null; title: string | null } | null };

const db = () => createAdminClient();
const COLS = "id, kind, enabled, instructions, rules, autonomy, version, updated_at, updated_by, autonomous, undo_minutes, send_from, send_to";

export async function getAgent(agencyId: string, kind: AgentKind): Promise<Agent> {
  const { data } = await db().from("agency_agents").select(COLS).eq("agency_id", agencyId).eq("kind", kind).maybeSingle();
  if (data) return { ...(data as Agent), send_from: String(data.send_from).slice(0, 5), send_to: String(data.send_to).slice(0, 5), rules: RulesSchema.safeParse(data.rules).data ?? {}, autonomy: { ...defaultAutonomy(kind), ...(data.autonomy as Record<string, Autonomy>) } };
  return { id: null, kind, enabled: false, instructions: DEFAULT_INSTRUCTIONS[kind] ?? "", rules: {}, autonomy: defaultAutonomy(kind), version: 0, updated_at: null, updated_by: null, autonomous: false, undo_minutes: 2, send_from: "09:00", send_to: "21:00" };
}

export async function listAgents(agencyId: string) {
  const { data } = await db().from("agency_agents").select("kind, enabled, version").eq("agency_id", agencyId);
  return new Map((data ?? []).map((a) => [a.kind as AgentKind, a as { kind: AgentKind; enabled: boolean; version: number }]));
}

/** Convierte las instrucciones en reglas (IA, rápido). Lo que no valida el esquema se descarta. */
export async function understand(instructions: string, kind: AgentKind = "interesados"): Promise<Rules> {
  const out = await askClaude({ system: UNDERSTAND_BY_KIND[kind] ?? UNDERSTAND_SYSTEM, prompt: instructions.slice(0, 6000), effort: "low", maxTokens: 1500 });
  const j = out.match(/\{[\s\S]*\}/)?.[0];
  if (!j) return {};
  try { return RulesSchema.safeParse(JSON.parse(j)).data ?? {}; } catch { return {}; }
}

/** Guarda una nueva versión del agente (instrucciones, reglas y autonomía), con su nota para el historial. */
async function saveVersion(m: Membership, kind: AgentKind, next: Pick<Agent, "instructions" | "rules" | "autonomy"> & { enabled?: boolean }, note: string) {
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede cambiar los agentes.");
  const cur = await getAgent(m.agency.id, kind);
  const version = cur.version + 1;
  const row = { agency_id: m.agency.id, kind, instructions: next.instructions, rules: next.rules, autonomy: next.autonomy, enabled: next.enabled ?? cur.enabled, version, updated_by: m.userId, updated_at: new Date().toISOString() };
  const { data, error } = await db().from("agency_agents").upsert(row, { onConflict: "agency_id,kind" }).select("id").single();
  if (error) throw new Error(error.message);
  await db().from("agency_agent_versions").insert({ agent_id: data.id, version, instructions: next.instructions, rules: next.rules, autonomy: next.autonomy, note, created_by: m.userId });
  return version;
}

export async function saveInstructions(m: Membership, kind: AgentKind, instructions: string) {
  const text = instructions.trim().slice(0, 6000);
  const bad = protectedCriteria(text);
  if (bad.length) throw new Error(`Las instrucciones no pueden usar criterios sobre ${bad.join(" ni ")}: sería discriminación (Ley 15/2022). Usa criterios de solvencia, documentación o disponibilidad.`);
  const cur = await getAgent(m.agency.id, kind);
  const rules = await understand(text, kind);
  return saveVersion(m, kind, { instructions: text, rules, autonomy: cur.autonomy }, "Instrucciones editadas");
}

export async function setAutonomy(m: Membership, kind: AgentKind, action: string, value: Autonomy) {
  const spec = actionsFor(kind).find((a) => a.key === action);
  if (!spec || (spec.options && !spec.options.includes(value))) throw new Error("Acción desconocida.");
  const cur = await getAgent(m.agency.id, kind);
  const label = spec.label[0];
  const word = spec.words?.[value]?.[0].toLowerCase() ?? { borrador: "solo borrador", aprobacion: "con tu aprobación", automatico: "automático" }[value];
  return saveVersion(m, kind, { instructions: cur.instructions, rules: cur.rules, autonomy: { ...cur.autonomy, [action]: value } }, `«${label}»: ${word}`);
}

export async function setEnabled(m: Membership, kind: AgentKind, enabled: boolean) {
  const cur = await getAgent(m.agency.id, kind);
  const rules = cur.id ? cur.rules : await understand(cur.instructions, kind);
  return saveVersion(m, kind, { instructions: cur.instructions, rules, autonomy: cur.autonomy, enabled }, enabled ? "Agente activado" : "Agente pausado");
}

export async function listVersions(agencyId: string, kind: AgentKind) {
  const a = await getAgent(agencyId, kind);
  if (!a.id) return [];
  const { data } = await db().from("agency_agent_versions").select("version, note, created_at, created_by").eq("agent_id", a.id).order("version", { ascending: false }).limit(30);
  return data ?? [];
}

export async function restoreVersion(m: Membership, kind: AgentKind, version: number) {
  const a = await getAgent(m.agency.id, kind);
  if (!a.id) return;
  const { data: v } = await db().from("agency_agent_versions").select("instructions, rules, autonomy").eq("agent_id", a.id).eq("version", version).maybeSingle();
  if (!v) throw new Error("Esa versión no existe.");
  return saveVersion(m, kind, { instructions: v.instructions, rules: RulesSchema.safeParse(v.rules).data ?? {}, autonomy: v.autonomy as Record<string, Autonomy> }, `Vuelta a la versión ${version}`);
}

/* ------------------------------ Trabajo del agente de interesados ------------------------------ */

async function leadContext(agencyId: string, leadId: string): Promise<(LeadContext & { contactId: string; assetId: string | null; agencyName: string }) | null> {
  const [{ data: l }, { data: act }, { data: ag }] = await Promise.all([
    db().from("agency_leads").select("id, contact_id, asset_id, source, needs, agency_contacts(full_name), agency_assets(id, title, address, external_ref, price, operation)").eq("id", leadId).eq("agency_id", agencyId).maybeSingle(),
    db().from("agency_activities").select("body").eq("agency_id", agencyId).eq("lead_id", leadId).eq("kind", "email").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db().from("agencies").select("name").eq("id", agencyId).single(),
  ]);
  if (!l) return null;
  const c = (Array.isArray(l.agency_contacts) ? l.agency_contacts[0] : l.agency_contacts) as { full_name: string } | null;
  const a = (Array.isArray(l.agency_assets) ? l.agency_assets[0] : l.agency_assets) as { id: string; title: string | null; address: string | null; external_ref: string | null; price: number | null; operation: string | null } | null;
  const msg = act?.body?.match(/«([\s\S]*)»/)?.[1] ?? l.needs ?? null;
  return {
    name: c?.full_name ?? "Interesado", message: msg, source: l.source, contactId: l.contact_id, assetId: a?.id ?? null, agencyName: ag?.name ?? "",
    asset: a ? { title: a.title, address: a.address, ref: a.external_ref, rent: a.operation?.startsWith("alquiler") && a.price ? Number(a.price) : null, operation: a.operation } : null,
  };
}

async function draftFor(agent: Agent, ctx: LeadContext & { agencyName: string }, action: string, reason: string, bookingUrl: string | null = null) {
  if (action === "revisar") return null;
  return askClaude({
    system: DRAFT_SYSTEM, effort: "low", maxTokens: 1200,
    prompt: `Agencia: ${ctx.agencyName}\n\nInstrucciones de la agencia:\n${agent.instructions}\n\nReglas entendidas: ${JSON.stringify(agent.rules)}\n\nInteresado: ${ctx.name} (vía ${ctx.source ?? "correo"})\nSu mensaje: ${ctx.message ?? "(sin mensaje)"}\nInmueble: ${ctx.asset ? [ctx.asset.title, ctx.asset.address, ctx.asset.ref && `ref. ${ctx.asset.ref}`, ctx.asset.rent && `${ctx.asset.rent} €/mes`].filter(Boolean).join(" · ") : "sin identificar"}\n\nLo que hay que hacer: ${action.replace("_", " ")}. Motivo: ${reason}${bookingUrl ? `\nEnlace para que el interesado elija la hora de la visita (inclúyelo tal cual): ${bookingUrl}` : ""}`,
  });
}

/** El agente estudia una oportunidad y deja su propuesta (decisión + borrador) para que la agencia la apruebe. */
export async function leadDocs(agencyId: string, leadId: string): Promise<LeadDoc[]> {
  const { data } = await db().from("agency_lead_documents").select("kind, holder, net_monthly, contract_type").eq("agency_id", agencyId).eq("lead_id", leadId);
  return (data ?? []).map((d) => ({ ...d, net_monthly: d.net_monthly == null ? null : Number(d.net_monthly) })) as LeadDoc[];
}

export async function runForLead(agencyId: string, leadId: string, o: { trial?: boolean; inboxId?: string | null } = {}) {
  const agent = await getAgent(agencyId, "interesados");
  if (!o.trial && !agent.enabled) return null;
  const [ctx, docs] = await Promise.all([leadContext(agencyId, leadId), leadDocs(agencyId, leadId)]);
  if (!ctx) return null;
  const d0 = decideWithDocs({ ...ctx, incomes: incomesFrom(docs) }, agent.rules, docs);
  const d = wantsNoContact(ctx.message) ? { action: "revisar" as const, reason: "Pide no ser contactado o está molesto: respóndele tú, si procede." } : d0;
  const bookingUrl = d.action === "proponer_visita" && ctx.assetId && !o.trial ? await visitLink(agencyId, leadId, ctx.assetId).catch(() => null) : null;
  const draft = await draftFor(agent, ctx, d.action, d.reason, bookingUrl).catch(() => null);
  // Una propuesta abierta por oportunidad: la nueva sustituye a la anterior que nadie había decidido.
  if (!o.trial) await db().from("agency_agent_runs").delete().eq("agency_id", agencyId).eq("lead_id", leadId).in("status", ["propuesta", "programada"]);
  const row = { agency_id: agencyId, agent_kind: "interesados", agent_version: agent.version, lead_id: leadId, contact_id: ctx.contactId, asset_id: ctx.assetId, inbox_message_id: o.inboxId ?? null, action: d.action, decision: d.reason, draft, draft_original: draft, status: o.trial ? "ensayo" : "propuesta" };
  const { data, error } = await db().from("agency_agent_runs").insert(row).select("id").eq("agency_id", agencyId).single();
  if (error) throw new Error(error.message);
  // «Automático» (o modo autónomo): se programa tras el plazo para deshacer y dentro del horario, salvo si está parado.
  // El margen para deshacer depende del riesgo de la acción: riesgo bajo sale al momento; alto, 5 minutos como mínimo.
  if (!o.trial && draft && effectiveAutonomy(agent, d.action) === "automatico" && !(await agentState(agencyId)).paused) await schedule(agencyId, data.id, { ...agent, undo_minutes: undoForAction("interesados", d.action, agent.undo_minutes) });
  return data.id as string;
}

/** Ensayo: cómo habría tratado el agente las últimas 10 oportunidades, sin enviar nada. */
export async function trial(m: Membership) {
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede probar el agente.");
  const { data: leads } = await db().from("agency_leads").select("id").eq("agency_id", m.agency.id).in("status", ["nuevo", "contactado"]).order("created_at", { ascending: false }).limit(10);
  await db().from("agency_agent_runs").delete().eq("agency_id", m.agency.id).eq("agent_kind", "interesados").eq("status", "ensayo");
  const ids = await Promise.all((leads ?? []).map((l) => runForLead(m.agency.id, l.id, { trial: true }).catch(() => null)));
  return ids.filter(Boolean).length;
}

export async function listRuns(agencyId: string, statuses: string[], limit = 30, kind?: AgentKind): Promise<Run[]> {
  let q = db().from("agency_agent_runs").select("id, agent_kind, agent_version, lead_id, contact_id, asset_id, action, decision, draft, status, created_at, decided_at, scheduled_send_at, recipient, agency_contacts(full_name), agency_assets(address, title)").eq("agency_id", agencyId).in("status", statuses);
  if (kind) q = q.eq("agent_kind", kind);
  const { data } = await q.order("created_at", { ascending: false }).limit(limit);
  return (data ?? []).map((r) => ({ ...r, agency_contacts: Array.isArray(r.agency_contacts) ? r.agency_contacts[0] : r.agency_contacts, agency_assets: Array.isArray(r.agency_assets) ? r.agency_assets[0] : r.agency_assets })) as Run[];
}

/** Aprobar y enviar por Gmail, marcar como enviada a mano o descartar una propuesta. */
export async function decideRun(m: Membership, runId: string, status: "enviada" | "descartada" | "enviar", draft?: string | null) {
  const { data: before } = await db().from("agency_agent_runs").select("agent_kind, action, draft, status").eq("id", runId).eq("agency_id", m.agency.id).maybeSingle();
  // Cómo acabó la propuesta: cuenta para que la autonomía se gane (Ajustes › Reglas).
  const outcome = async () => {
    if (!before || before.status !== "propuesta") return;
    const { recordOutcome, sameAsProposed, isScope } = await import("./decision");
    if (!isScope(before.agent_kind)) return;
    const o = status === "descartada" ? "descartada" : draft == null || sameAsProposed(draft, before.draft ?? "") ? "tal_cual" : "corregida";
    await recordOutcome(m.agency.id, before.agent_kind, before.action, o, { ref: runId, actor: m.userId });
  };
  if (status === "enviar") {
    const { sendReply } = await import("./connections");
    const ok = await sendReply(m.agency.id, runId, (draft ?? "").trim(), m.userId);
    if (ok === "limite") throw new Error("Esta cuenta ha llegado al límite diario de envíos de Google. Se podrá enviar mañana.");
    if (!ok) throw new Error("No se ha podido enviar desde Urbalens: vuelve a conectar el correo con permiso para enviar, o copia el texto y márcalo como enviado.");
    await outcome();
    return;
  }
  const patch: Record<string, unknown> = { status, sent_via: status === "enviada" ? "manual" : null, decided_by: m.userId, decided_at: new Date().toISOString() };
  if (draft != null) patch.draft = draft.slice(0, 8000);
  await db().from("agency_agent_runs").update(patch).eq("id", runId).eq("agency_id", m.agency.id).eq("status", "propuesta");
  await outcome();
}

/* ------------------------------ Mejoras propuestas ------------------------------ */

export type Suggestion = { id: string; title: string; evidence: string; instruction: string; status: string; blocked_reason: string | null; created_at: string };

export async function listSuggestions(agencyId: string): Promise<Suggestion[]> {
  const { data } = await db().from("agency_agent_suggestions").select("id, title, evidence, instruction, status, blocked_reason, created_at").eq("agency_id", agencyId).eq("agent_kind", "interesados").in("status", ["pendiente", "bloqueada"]).order("created_at", { ascending: false }).limit(20);
  return (data ?? []) as Suggestion[];
}

/**
 * El agente mira lo que ha pasado (cambios a sus borradores, documentos que faltan, interesados que avanzan)
 * y propone como mucho 3 mejoras a sus instrucciones. Las que usarían rasgos protegidos quedan bloqueadas.
 */
export async function proposeImprovements(agencyId: string) {
  const agent = await getAgent(agencyId, "interesados");
  if (!agent.id) return 0;
  const since = new Date(Date.now() - 60 * 86_400_000).toISOString();
  const [{ data: runs }, { data: leads }, { data: prev }] = await Promise.all([
    db().from("agency_agent_runs").select("lead_id, action, decision, status, draft, draft_original").eq("agency_id", agencyId).eq("agent_kind", "interesados").neq("status", "ensayo").gte("created_at", since).limit(500),
    db().from("agency_leads").select("id, status, created_at, stage_changed_at").eq("agency_id", agencyId).gte("created_at", since).limit(1000),
    db().from("agency_agent_suggestions").select("title").eq("agency_id", agencyId).eq("agent_kind", "interesados"),
  ]);
  const sum = summarizeOutcomes((runs ?? []) as OutcomeRun[], (leads ?? []) as OutcomeLead[]);
  if (!sum.enough) return 0;
  const out = await askClaude({ system: SUGGEST_SYSTEM, effort: "medium", maxTokens: 2000, prompt: `Instrucciones actuales:\n${agent.instructions}\n\nDatos de los últimos 60 días:\n${JSON.stringify({ ...sum, enough: undefined })}` });
  const j = out.match(/\[[\s\S]*\]/)?.[0];
  const list = j ? (() => { try { return SuggestionSchema.safeParse(JSON.parse(j)).data ?? []; } catch { return []; } })() : [];
  const seen = new Set((prev ?? []).map((x) => x.title.toLowerCase()));
  const rows = list.filter((x) => !seen.has(x.title.toLowerCase())).map((x) => {
    const bad = protectedCriteria(`${x.title}. ${x.instruction}`);
    return { agency_id: agencyId, agent_kind: "interesados", title: x.title, evidence: x.evidence, instruction: x.instruction, status: bad.length ? "bloqueada" : "pendiente", blocked_reason: bad.length ? `Sería discriminación por ${bad.join(" y ")}. El agente no puede aprender esto.` : null };
  });
  // aislado: cada fila se construye arriba con agency_id: agencyId
  if (rows.length) await db().from("agency_agent_suggestions").insert(rows);
  return rows.length;
}

/** Aceptar una mejora: se añade a las instrucciones y queda una versión nueva con su nota. */
export async function decideSuggestion(m: Membership, id: string, accept: boolean) {
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede cambiar los agentes.");
  const { data: sg } = await db().from("agency_agent_suggestions").select("title, instruction, status").eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!sg || sg.status !== "pendiente") return;
  if (accept) {
    const cur = await getAgent(m.agency.id, "interesados");
    const text = `${cur.instructions.trim()}\n${sg.instruction.trim()}`;
    if (protectedCriteria(text).length) throw new Error("Esa mejora no se puede aplicar: usaría criterios protegidos.");
    const rules = await understand(text);
    await saveVersion(m, "interesados", { instructions: text, rules, autonomy: cur.autonomy }, `Mejora aceptada: ${sg.title}`);
  }
  await db().from("agency_agent_suggestions").update({ status: accept ? "aceptada" : "descartada", decided_by: m.userId, decided_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", id);
}

/** Tarea diaria: cada agencia con el agente activo recibe propuestas como mucho una vez por semana. */
export async function weeklyImprovements() {
  const { data } = await db().from("agency_agents").select("agency_id").eq("kind", "interesados").eq("enabled", true).limit(5000);
  const week = new Date(Date.now() - 7 * 86_400_000).toISOString();
  let made = 0;
  for (const a of data ?? []) {
    const { count } = await db().from("agency_agent_suggestions").select("id", { count: "exact", head: true }).eq("agency_id", a.agency_id).gte("created_at", week);
    if (!count) made += await proposeImprovements(a.agency_id).catch((e) => { console.error("mejoras", a.agency_id, e); return 0; });
  }
  return made;
}

/* ------------------------------ Modo autónomo y parada ------------------------------ */

export type AgentState = { paused: boolean; paused_reason: string | null; paused_at: string | null; paused_by: string | null };
export async function agentState(agencyId: string): Promise<AgentState> {
  const { data } = await db().from("agency_agent_state").select("paused, paused_reason, paused_at, paused_by").eq("agency_id", agencyId).maybeSingle();
  return (data as AgentState | null) ?? { paused: false, paused_reason: null, paused_at: null, paused_by: null };
}

const madridMinutes = (d: Date) => { const p = madridParts(d); return p.h * 60 + p.mi; };

export async function schedule(agencyId: string, runId: string, agent: Pick<Agent, "undo_minutes" | "send_from" | "send_to">) {
  const at = nextSendTime(new Date(), { undoMinutes: agent.undo_minutes, from: agent.send_from, to: agent.send_to }, madridMinutes);
  await db().from("agency_agent_runs").update({ status: "programada", scheduled_send_at: at.toISOString() }).eq("agency_id", agencyId).eq("id", runId);
  await enqueue("agent.send", { runId }, { agencyId, runAt: at, dedupeKey: `send:${runId}:${at.getTime()}`, maxAttempts: 3 });
}

/** Parar todos los agentes de la agencia: nada más sale y lo programado vuelve a «Por aprobar». */
export async function pauseAgents(agencyId: string, by: string | null, reason: string) {
  await db().from("agency_agent_state").upsert({ agency_id: agencyId, paused: true, paused_reason: reason, paused_at: new Date().toISOString(), paused_by: by });
  await db().from("agency_agent_runs").update({ status: "propuesta", scheduled_send_at: null }).eq("agency_id", agencyId).eq("status", "programada");
}

export async function resumeAgents(m: Membership) {
  await db().from("agency_agent_state").upsert({ agency_id: m.agency.id, paused: false, paused_reason: null, resumed_at: new Date().toISOString(), resumed_by: m.userId });
}

export async function setAutonomous(m: Membership, on: boolean) {
  const cur = await getAgent(m.agency.id, "interesados");
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede activar el modo autónomo.");
  await saveVersion(m, "interesados", { instructions: cur.instructions, rules: cur.id ? cur.rules : await understand(cur.instructions), autonomy: cur.autonomy, enabled: on ? true : cur.enabled }, on ? "Modo autónomo activado" : "Modo autónomo desactivado");
  await db().from("agency_agents").update({ autonomous: on }).eq("agency_id", m.agency.id).eq("kind", "interesados");
}

export async function setSendSettings(m: Membership, s: { undo_minutes: number; send_from: string; send_to: string }) {
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede cambiar el horario de envío.");
  if (!(s.send_from < s.send_to)) throw new Error("La hora de fin debe ser posterior a la de inicio.");
  const cur = await getAgent(m.agency.id, "interesados");
  if (!cur.id) await setEnabled(m, "interesados", cur.enabled);
  await db().from("agency_agents").update({ undo_minutes: Math.min(60, Math.max(0, Math.round(s.undo_minutes))), send_from: s.send_from, send_to: s.send_to }).eq("agency_id", m.agency.id).eq("kind", "interesados");
}

/** Cancelar un envío programado: vuelve a «Por aprobar» para revisarlo o descartarlo. */
export async function cancelScheduled(m: Membership, runId: string) {
  await db().from("agency_agent_runs").update({ status: "propuesta", scheduled_send_at: null }).eq("id", runId).eq("agency_id", m.agency.id).eq("status", "programada");
}

/** Trabajo de envío: comprueba que sigue programado, que no se ha parado y que está en horario; si Google falla seguido, para. */
async function sendScheduled(agencyId: string, runId: string) {
  const { data: run } = await db().from("agency_agent_runs").select("status, draft, scheduled_send_at").eq("agency_id", agencyId).eq("id", runId).maybeSingle();
  if (!run || run.status !== "programada" || !run.draft) return;
  if ((await agentState(agencyId)).paused) { await db().from("agency_agent_runs").update({ status: "propuesta", scheduled_send_at: null }).eq("agency_id", agencyId).eq("id", runId); return; }
  const agent = await getAgent(agencyId, "interesados");
  const now = new Date(), min = madridMinutes(now);
  const m = (t: string) => { const [h, mi] = t.split(":").map(Number); return h * 60 + mi; };
  if (min < m(agent.send_from) || min >= m(agent.send_to)) { await schedule(agencyId, runId, { ...agent, undo_minutes: 0 }); return; }
  const { sendReply } = await import("./connections");
  try {
    const r = await sendReply(agencyId, runId, run.draft, null);
    if (r === "limite") { const at = nextSendTime(new Date(now.getTime() + 24 * 3_600_000 - min * 60_000), { undoMinutes: 0, from: agent.send_from, to: agent.send_to }, madridMinutes); await db().from("agency_agent_runs").update({ scheduled_send_at: at.toISOString() }).eq("agency_id", agencyId).eq("id", runId); await enqueue("agent.send", { runId }, { agencyId, runAt: at, dedupeKey: `send:${runId}:${at.getTime()}`, maxAttempts: 3 }); return; }
    if (!r) await db().from("agency_agent_runs").update({ status: "propuesta", scheduled_send_at: null }).eq("agency_id", agencyId).eq("id", runId);
  } catch (e) {
    const { count } = await db().from("agent_jobs").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("kind", "agent.send").not("last_error", "is", null).gte("created_at", new Date(Date.now() - 3_600_000).toISOString());
    if ((count ?? 0) + 1 >= MAX_SEND_FAILURES) await pauseAgents(agencyId, null, `Parados automáticamente: Google ha rechazado ${MAX_SEND_FAILURES} envíos seguidos (${e instanceof Error ? e.message.slice(0, 120) : "error"}). Revisa la conexión del correo y reanuda.`);
    throw e;
  }
}

registerJob("agent.send", async (j) => { if (j.agency_id) await sendScheduled(j.agency_id, String(j.payload.runId)); });

/** Se llama al crear una oportunidad desde el correo: si el agente está activo, prepara su propuesta. */
export async function queueLeadForAgent(agencyId: string, leadId: string, inboxId: string | null = null, messageId?: string) {
  await enqueue("agent.lead", { leadId, inboxId }, { agencyId, dedupeKey: `agent:interesados:${leadId}:${messageId ?? inboxId ?? "inicio"}` });
}

registerJob("agent.lead", async (j) => { if (j.agency_id) await runForLead(j.agency_id, String(j.payload.leadId), { inboxId: j.payload.inboxId ? String(j.payload.inboxId) : null }); });

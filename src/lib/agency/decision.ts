import "server-only";
/**
 * Reglas de decisión de la IA (paso 6), parte de servidor. La lógica está en decision-core.ts (sin red, con tests).
 * - Las reglas del Gestor IA y del Asistente se guardan en agency_ai_rules.
 * - El modo de los agentes sigue en agency_agents.autonomy (setAutonomy), para no tener el dato dos veces.
 * - El límite de «Aprobar un presupuesto» es el umbral de incidencias de la agencia (agencies.incident_threshold).
 * - Cada propuesta aprobada, corregida o descartada se anota en agency_ai_outcomes: así la autonomía se gana.
 */
import { createAdminClient } from "@/lib/supabase/admin";
import type { Membership } from "./service";
import { canManage } from "./service";
import { actionsFor, type AgentKind } from "./agents-core";
import { getAgent, setAutonomy } from "./agents";
import {
  AGENT_SCOPES, CATALOG, SCOPES, agentSpec, sameAsProposed, decide, effective, fromAgent, parseRule, rowView, specOf, toAgent,
  type Ctx, type Mode, type Outcome, type Rule, type RuleRowView, type Scope, type Spec,
} from "./decision-core";

const db = () => createAdminClient();
export { sameAsProposed };
const k = (scope: string, action: string) => `${scope}.${action}`;
export const isScope = (s: unknown): s is Scope => typeof s === "string" && (SCOPES as string[]).includes(s);

/** La especificación de una acción: del catálogo, o de las acciones del agente. */
export function specFor(scope: Scope, action: string): (Spec & { modes?: Mode[] }) | null {
  if (AGENT_SCOPES.includes(scope)) {
    const a = actionsFor(scope as AgentKind).find((x) => x.key === action);
    return a ? agentSpec(a) : null;
  }
  return specOf(scope, action);
}

export async function listRules(agencyId: string): Promise<Map<string, Rule & { updated_at?: string }>> {
  const { data } = await db().from("agency_ai_rules").select("scope, action, risk, mode, limits, updated_at").eq("agency_id", agencyId);
  return new Map((data ?? []).map((r) => [k(r.scope, r.action), { risk: r.risk, mode: r.mode, limits: r.limits, updated_at: r.updated_at }]));
}

/** Los últimos resultados por acción (los más recientes primero), como mucho 50 por acción. */
export async function outcomesByAction(agencyId: string): Promise<Map<string, Outcome[]>> {
  const { data } = await db().from("agency_ai_outcomes").select("scope, action, outcome, created_at").eq("agency_id", agencyId).order("created_at", { ascending: false }).limit(3000);
  const out = new Map<string, Outcome[]>();
  for (const r of data ?? []) {
    const list = out.get(k(r.scope, r.action)) ?? [];
    if (list.length < 50) list.push(r.outcome as Outcome);
    out.set(k(r.scope, r.action), list);
  }
  return out;
}

async function threshold(agencyId: string) {
  const { data } = await db().from("agencies").select("incident_threshold").eq("id", agencyId).maybeSingle();
  return Number(data?.incident_threshold ?? 300);
}

export type RulesBlock = { scope: Scope; title: [string, string]; enabled: boolean | null; rows: RuleRowView[] };

/** Todo lo que enseña Ajustes › Reglas: un bloque por IA, una fila por acción. */
export async function rulesView(agencyId: string): Promise<RulesBlock[]> {
  const [rules, outcomes, limit, agents] = await Promise.all([
    listRules(agencyId), outcomesByAction(agencyId), threshold(agencyId),
    Promise.all(AGENT_SCOPES.map((s) => getAgent(agencyId, s as AgentKind))),
  ]);
  return SCOPES.map((scope) => {
    const agent = agents.find((a) => a.kind === scope);
    const specs = agent ? actionsFor(agent.kind).map(agentSpec) : CATALOG[scope].actions;
    return {
      scope, title: CATALOG[scope].title, enabled: agent ? agent.enabled : null,
      rows: specs.map((spec) => rowView(scope, spec, rules.get(k(scope, spec.key)), outcomes.get(k(scope, spec.key)) ?? [], {
        agentMode: agent ? fromAgent(agent.autonomy[spec.key] ?? "aprobacion") : null,
        threshold: limit,
      })),
    };
  });
}

/** Una sola fila, para el agente de IA (ver_reglas) y para comprobar antes de cambiar. */
export async function ruleRow(agencyId: string, scope: Scope, action: string) {
  return (await rulesView(agencyId)).find((b) => b.scope === scope)?.rows.find((r) => r.key === action) ?? null;
}

export type RuleInput = { risk?: string | null; mode?: string | null; max_eur?: string | number | null; from?: string | null; to?: string | null; reset?: boolean };

/**
 * Cambia la regla de una acción. Solo quien administra la agencia (el permiso «reglas.editar» lo comprueba quien
 * llama: la acción del panel o la herramienta del agente). Valida todo; el suelo fijo no se puede saltar.
 */
export async function saveRule(m: Membership, scope: Scope, action: string, input: RuleInput) {
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede cambiar las reglas de la IA.");
  const spec = specFor(scope, action);
  if (!spec) throw new Error("Esa acción no existe.");
  const agency = m.agency.id;

  if (input.reset) {
    await db().from("agency_ai_rules").delete().eq("agency_id", agency).eq("scope", scope).eq("action", action);
    if (AGENT_SCOPES.includes(scope)) {
      const def = actionsFor(scope as AgentKind).find((a) => a.key === action)?.def;
      if (def) await setAutonomy(m, scope as AgentKind, action, def);
    }
    return;
  }

  const rule = parseRule(spec, input);
  if (rule.mode && spec.modes && !spec.modes.includes(rule.mode)) throw new Error("Ese modo no está disponible para esta acción.");

  if (AGENT_SCOPES.includes(scope)) {
    if (rule.mode) await setAutonomy(m, scope as AgentKind, action, toAgent(rule.mode));
    rule.mode = null;
  }
  if (spec.owner && rule.limits?.max_eur != null) {
    await db().from("agencies").update({ incident_threshold: rule.limits.max_eur }).eq("id", agency);
  }
  const { error } = await db().from("agency_ai_rules").upsert(
    { agency_id: agency, scope, action, risk: rule.risk, mode: rule.mode, limits: rule.limits, updated_by: m.userId, updated_at: new Date().toISOString() },
    { onConflict: "agency_id,scope,action" },
  );
  if (error) throw new Error("No se ha podido guardar la regla. Inténtalo de nuevo.");
}

/** Qué se hace con una acción concreta de esta agencia, ahora. Sin IA. */
export async function decideFor(agencyId: string, scope: Scope, action: string, ctx: Omit<Ctx, "threshold"> = {}) {
  const spec = specFor(scope, action);
  if (!spec) return null;
  const [rules, limit] = await Promise.all([listRules(agencyId), threshold(agencyId)]);
  const rule = rules.get(k(scope, action));
  return { spec, risk: effective(spec, rule).risk, decision: decide(spec, rule, { ...ctx, threshold: limit }) };
}

/**
 * Anota cómo acabó una propuesta de la IA. Nunca rompe lo que la persona estaba haciendo: si falla, se ignora.
 */
export async function recordOutcome(agencyId: string, scope: Scope, action: string, outcome: Outcome, o: { ref?: string | null; actor?: string | null } = {}) {
  if (!specFor(scope, action)) return;
  try {
    await db().from("agency_ai_outcomes").insert({ agency_id: agencyId, scope, action, outcome, ref: o.ref ? String(o.ref).slice(0, 80) : null, actor: o.actor ?? null });
  } catch { /* el registro de resultados no debe bloquear la acción */ }
}

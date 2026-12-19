import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { agencyAccess } from "@/lib/accounts-core";

export type AppError = {
  id: string; source: "servidor" | "navegador"; message: string; stack: string | null; path: string | null; digest: string | null;
  user_agent: string | null; count: number; first_seen: string; last_seen: string; resolved_at: string | null;
  last_agency_id: string | null; agency: string | null;
};
export type ErrorFilter = "abiertos" | "resueltos" | "todos";

const DAY = 86_400_000;
const since = (days: number) => new Date(Date.now() - days * DAY).toISOString();

/** Cifras de la tarjeta de errores. */
export async function errorSummary() {
  const db = createAdminClient();
  const head = { count: "exact" as const, head: true };
  const [open, new24, active24, sources] = await Promise.all([
    db.from("app_errors").select("id", head).is("resolved_at", null),
    db.from("app_errors").select("id", head).gte("first_seen", since(1)),
    db.from("app_errors").select("id", head).is("resolved_at", null).gte("last_seen", since(1)),
    db.from("source_status").select("source", head).eq("ok", false),
  ]);
  return { open: open.count ?? 0, new24: new24.count ?? 0, active24: active24.count ?? 0, sourcesDown: sources.count ?? 0 };
}

/** Errores agrupados, los más recientes primero, con el nombre de la última agencia afectada. */
export async function listErrors(filter: ErrorFilter, limit = 200): Promise<AppError[]> {
  const db = createAdminClient();
  let q = db.from("app_errors").select("id, source, message, stack, path, digest, user_agent, count, first_seen, last_seen, resolved_at, last_agency_id, agencies(name)").order("last_seen", { ascending: false }).limit(limit);
  if (filter === "abiertos") q = q.is("resolved_at", null);
  if (filter === "resueltos") q = q.not("resolved_at", "is", null);
  const { data } = await q;
  return (data ?? []).map((r) => {
    const a = r.agencies as { name: string } | { name: string }[] | null;
    return { ...r, agency: (Array.isArray(a) ? a[0]?.name : a?.name) ?? null } as AppError;
  });
}

/** Fuentes oficiales y su última comprobación (las caídas primero). */
export async function sourceHealth() {
  const { data } = await createAdminClient().from("source_status").select("source, label, kind, ok, rows, detail, checked_at").order("ok").order("label");
  return (data ?? []) as { source: string; label: string; kind: string; ok: boolean; rows: number | null; detail: string | null; checked_at: string }[];
}

type Usage = {
  daily: { day: string; users: number; agencies: number; views: number }[];
  sections: { section: string; views: number; users: number; agencies: number }[];
  by_agency: Record<string, { views: number; users: number; last: string }>;
  last_seen: Record<string, string>;
  active: { users_1d: number; users_7d: number; users_30d: number; agencies_7d: number; agencies_30d: number };
};

/** Uso del panel en los últimos días (una consulta agregada en la base de datos). */
export async function usage(days: number): Promise<Usage> {
  const { data, error } = await createAdminClient().rpc("backoffice_usage", { p_days: days });
  if (error || !data) return { daily: [], sections: [], by_agency: {}, last_seen: {}, active: { users_1d: 0, users_7d: 0, users_30d: 0, agencies_7d: 0, agencies_30d: 0 } };
  return data as Usage;
}

/** Cuántas veces se ha usado cada función en el periodo, sumando todas las agencias. */
export async function featureUsage(days: number) {
  const db = createAdminClient();
  const from = since(days);
  const head = { count: "exact" as const, head: true };
  const n = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;
  const rows: [string, PromiseLike<{ count: number | null }>][] = [
    ["Agencias dadas de alta", db.from("agencies").select("id", head).gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Inmuebles añadidos", db.from("agency_assets").select("id", head).gte("created_at", from)],
    ["Informes generados (agencias y particulares)", db.from("reports").select("id", head).gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Documentos y fotos leídos por la IA", db.from("agency_files").select("id", head).eq("status", "leido").gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Anuncios redactados por la IA", db.from("agency_activities").select("id", head).eq("actor", "ia").eq("section", "anuncio").gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Contratos redactados", db.from("agency_contracts").select("id", head).not("body", "is", null).gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Conversaciones con el asistente", db.from("agency_chats").select("id", head).gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Informes compartidos con clientes", db.from("agency_shares").select("id", head).gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Contactos nuevos", db.from("agency_contacts").select("id", head).gte("created_at", from)],
    // aislado: métrica de plataforma del backoffice (todas las agencias)
    ["Oportunidades nuevas", db.from("agency_leads").select("id", head).gte("created_at", from)],
  ];
  const values = await Promise.all(rows.map(([, q]) => n(q)));
  return rows.map(([label], i) => ({ label, value: values[i] }));
}

export type AgencyRow = {
  id: string; name: string; plan: string; created_at: string; trial_ends_at: string | null; state: "pago" | "prueba" | "caducada";
  daysLeft: number | null; members: number; assets: number; last: string | null; views: number; users: number;
};

/** Una fila por agencia: plan, tamaño y última actividad, para ver quién usa Urbalens de verdad. */
export async function agencyTable(u: Usage): Promise<AgencyRow[]> {
  const db = createAdminClient();
  const [{ data: agencies }, { data: sizes }] = await Promise.all([
    db.from("agencies").select("id, name, plan, created_at, trial_ends_at").order("created_at", { ascending: false }).limit(1000),
    db.rpc("backoffice_agency_sizes"),
  ]);
  const size = (sizes ?? {}) as Record<string, { members: number; assets: number }>;
  return (agencies ?? []).map((a) => {
    const acc = agencyAccess(a);
    const s = u.by_agency[a.id];
    return {
      id: a.id, name: a.name, plan: a.plan, created_at: a.created_at, trial_ends_at: a.trial_ends_at,
      state: acc.plan !== "prueba" ? "pago" : acc.expired ? "caducada" : "prueba", daysLeft: acc.daysLeft,
      members: size[a.id]?.members ?? 0, assets: size[a.id]?.assets ?? 0, last: u.last_seen[a.id] ?? null, views: s?.views ?? 0, users: s?.users ?? 0,
    };
  });
}

/** Cuentas de particulares (para dar contexto a la cifra de informes). */
export async function individualAccounts() {
  const { count } = await createAdminClient().from("profiles").select("id", { count: "exact", head: true }).eq("account_type", "particular");
  return count ?? 0;
}

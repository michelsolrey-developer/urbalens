/** Tablas con `agency_id`: cada consulta a ellas tiene que quedarse dentro de una agencia. */
export const AGENCY_TABLES = [
  "agency_activities", "agency_agent_runs", "agency_agent_state", "agency_agent_suggestions", "agency_agents", "agency_ai_outcomes",
  "agency_ai_rules", "agency_api_keys", "agency_arrears", "agency_arrears_events", "agency_asset_contacts", "agency_assets", "agency_audit_log", "agency_buildings", "agency_chats", "agency_client_reports", "agency_clients", "agency_connections",
  "agency_contacts", "agency_contracts", "agency_documents", "agency_files", "agency_inbox_messages", "agency_incidents", "agency_invites",
  "agency_lead_documents", "agency_lead_stages", "agency_leads", "agency_members", "agency_messages", "agency_notifications", "agency_offers",
  "agency_owner_links", "agency_owner_reports", "agency_payment_plans", "agency_portals", "agency_powers", "agency_procedures", "agency_proposals", "agency_rent_payments",
  "agency_rent_updates", "agency_shares", "agency_suppliers", "agency_thread_participants", "agency_threads", "agency_upload_links",
  "agency_visit_bookings", "agency_visit_links", "agency_visit_settings", "agency_work_orders",
] as const;
export type AgencyTable = (typeof AGENCY_TABLES)[number];

export type Finding = { file: string; line: number; table: string };

/**
 * Busca consultas a tablas de agencia que no se quedan dentro de una agencia. Una consulta está bien si:
 * pasa por `forAgency(…)`, filtra o escribe `agency_id` en la misma sentencia, o lleva justo antes (o en su línea)
 * un comentario `// aislado: motivo` que explica por qué es segura (p. ej., busca por un id ya comprobado).
 */
export function unscopedQueries(file: string, src: string): Finding[] {
  const out: Finding[] = [];
  const re = /\.from\(\s*["'`](agency_[a-z_]+)["'`]\s*\)/g;
  for (let m = re.exec(src); m; m = re.exec(src)) {
    if (!(AGENCY_TABLES as readonly string[]).includes(m[1])) continue;
    const start = src.lastIndexOf("\n", m.index) + 1;
    const before = src.slice(Math.max(0, start - 400), m.index);
    const prevLines = before.split("\n").slice(-3).join("\n");
    if (/\/\/\s*aislado:/.test(prevLines)) continue;
    // Receptor: lo que va justo antes de `.from(` en la misma expresión.
    const head = src.slice(Math.max(0, m.index - 120), m.index);
    if (/forAgency\([^)]*\)\s*$/.test(head) || /\bscoped\s*$/.test(head)) continue;
    // Sentencia: hasta el primer «;» o «,» al final de línea, una línea en blanco o la siguiente consulta
    // (así cada consulta de un Promise.all cuenta por separado).
    const tail = src.slice(m.index, m.index + 900);
    const next = tail.slice(6).search(/\.from\(/);
    const end = tail.search(/[;,]\s*(\n|$)|\n\s*\n/);
    const stop = next >= 0 && (end < 0 || next + 6 < end) ? next + 6 : end;
    const stmt = stop >= 0 ? tail.slice(0, stop) : tail;
    if (/agency_id/.test(stmt)) continue;
    out.push({ file, line: src.slice(0, m.index).split("\n").length, table: m[1] });
  }
  return out;
}

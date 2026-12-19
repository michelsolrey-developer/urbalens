/** Tipos de aviso en directo que emite la base de datos (ver migración avisos_en_directo). */
export type LiveKind = "caso" | "inmueble" | "archivo" | "agente";

/** ¿Este aviso interesa a la vista? Sin filtros, cualquiera. Con id, solo los de ese elemento. */
export function liveMatch(payload: unknown, kinds?: readonly LiveKind[], id?: string): boolean {
  if (!payload || typeof payload !== "object") return false;
  const p = payload as { tipo?: unknown; id?: unknown };
  if (typeof p.tipo !== "string") return false;
  if (kinds?.length && !kinds.includes(p.tipo as LiveKind)) return false;
  if (id && p.id !== id) return false;
  return true;
}

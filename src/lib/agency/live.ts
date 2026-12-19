import "server-only";

/** Agencia cuyo canal en directo escucha el panel, o null en modo prueba (no hay Supabase real al que conectar). */
export function liveAgency(agencyId: string): string | null {
  if (process.env.NODE_ENV !== "production" && process.env.UL_FIXTURES === "1") return null;
  return agencyId;
}

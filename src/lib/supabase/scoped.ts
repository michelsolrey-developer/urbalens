import "server-only";
import { createAdminClient } from "./admin";
import { AGENCY_TABLES, type AgencyTable } from "@/lib/security/isolation";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
type Client = ReturnType<typeof createAdminClient>;
type Row = Record<string, unknown>;

/**
 * Acceso a datos de UNA agencia. Cada lectura, cambio o borrado lleva `agency_id = …` sin que haya que
 * acordarse, y cada alta lo pone (si trae otro, falla). Es la barrera que impide que una agencia vea datos de otra
 * aunque una consulta busque solo por id. Úsalo para todo lo nuevo; el test de aislamiento vigila el resto.
 */
export function forAgency(agencyId: string, client: Client = createAdminClient()) {
  if (typeof agencyId !== "string" || !UUID.test(agencyId)) throw new Error("Agencia no válida.");
  const stamp = <V extends Row | Row[]>(v: V): V => {
    const one = (r: Row) => {
      if (r.agency_id !== undefined && r.agency_id !== agencyId) throw new Error("Ese dato es de otra agencia.");
      return { ...r, agency_id: agencyId };
    };
    return (Array.isArray(v) ? v.map(one) : one(v)) as unknown as V;
  };
  return {
    agencyId,
    from(table: AgencyTable) {
      if (!AGENCY_TABLES.includes(table)) throw new Error(`La tabla ${table} no es de agencia.`);
      const q = () => client.from(table);
      return {
        select: (columns?: string, opts?: { count?: "exact" | "planned" | "estimated"; head?: boolean }) => q().select(columns, opts).eq("agency_id", agencyId),
        update: (values: Row, opts?: { count?: "exact" | "planned" | "estimated" }) => q().update(stamp(values), opts).eq("agency_id", agencyId),
        delete: (opts?: { count?: "exact" | "planned" | "estimated" }) => q().delete(opts).eq("agency_id", agencyId),
        insert: (values: Row | Row[], opts?: { count?: "exact" | "planned" | "estimated"; defaultToNull?: boolean }) => q().insert(stamp(values), opts),
        upsert: (values: Row | Row[], opts?: { onConflict?: string; ignoreDuplicates?: boolean; count?: "exact" | "planned" | "estimated"; defaultToNull?: boolean }) => q().upsert(stamp(values), opts),
      };
    },
  };
}

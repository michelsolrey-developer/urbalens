import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type Entry = {
  agencyId: string;
  actor: "persona" | "ia" | "sistema";
  action: string;
  userId?: string | null;
  role?: string | null;
  label?: string | null;
  entity?: string | null;
  entityId?: string | null;
  via?: "panel" | "api" | "agente" | "sistema";
};

/**
 * Añade una fila al registro de actividad. La base de datos encadena el hash y no deja cambiarla ni borrarla.
 * Nunca rompe la acción que registra: si falla, se anota en el log del servidor.
 */
export async function audit(e: Entry) {
  try {
    const { error } = await createAdminClient().from("agency_audit_log").insert({
      agency_id: e.agencyId, actor: e.actor, action: e.action.slice(0, 80), user_id: e.userId ?? null, role: e.role ?? null,
      label: e.label?.slice(0, 200) ?? null, entity: e.entity?.slice(0, 40) ?? null, entity_id: e.entityId?.slice(0, 80) ?? null, via: e.via ?? "panel",
    });
    if (error) console.error("audit", error.message);
  } catch (err) {
    console.error("audit", err);
  }
}

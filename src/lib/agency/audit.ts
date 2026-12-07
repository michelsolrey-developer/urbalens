import "server-only";
import { audit, type Entry } from "./audit-log";
import { lredirect } from "@/i18n/server";
import { requireMembership, type Membership } from "./service";
import { can } from "./roles-core";
import { ACTIONS, type ActionKey } from "./audit-core";

export { audit };

/** Registro de algo que ha hecho una persona del equipo. */
export const auditMember = (m: Membership, action: string, more: Partial<Entry> = {}) =>
  audit({ agencyId: m.agency.id, actor: "persona", userId: m.userId, role: m.role, action, ...more });

/** ¿Puede este miembro hacer la acción? Si no, deja constancia del intento. */
export async function allowed(m: Membership, key: ActionKey, via: Entry["via"] = "panel") {
  if (can(m.role, ACTIONS[key].perm)) return true;
  await auditMember(m, `denegado:${key}`, { via });
  return false;
}

/**
 * Para acciones del panel: sesión + agencia + permiso. Sin permiso, lleva a una página que lo explica.
 * Las acciones que cambian algo quedan en el registro; las de solo lectura, no.
 */
export async function requireMember(key: ActionKey, next = "/panel", target?: { entity?: string; id?: string | null }): Promise<Membership> {
  const m = await requireMembership(next);
  if (!(await allowed(m, key))) return lredirect(`/panel/sin-permiso?accion=${encodeURIComponent(key)}`);
  if (ACTIONS[key].perm !== "leer") await auditMember(m, key, { entity: target?.entity ?? null, entityId: target?.id ?? null });
  return m;
}

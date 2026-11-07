import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentUser, getMembership } from "@/lib/agency/service";
import { lredirect } from "@/i18n/server";
import { fingerprint, sectionOf } from "./core";

/**
 * ¿Tiene esta persona el rol «superadmin» de la plataforma? Se lee de platform_roles, que solo
 * puede escribir el servidor (nadie puede dárselo a sí mismo). Una consulta por petición.
 */
export const isSuperadmin = cache(async function isSuperadmin(userId: string | null | undefined): Promise<boolean> {
  if (!userId) return false;
  const { data, error } = await createAdminClient().from("platform_roles").select("role").eq("user_id", userId).maybeSingle();
  if (error) { console.error("backoffice: no se pudo leer el rol", error.message); return false; }
  return data?.role === "superadmin";
});

/**
 * Solo para superadmins. Sin sesión → iniciar sesión; con cualquier otra cuenta → 404
 * (el backoffice no se anuncia).
 */
export async function requireBackoffice(next = "/backoffice") {
  const user = await currentUser();
  if (!user) return lredirect(`/login?tipo=agencia&next=${encodeURIComponent(next)}`);
  if (!(await isSuperadmin(user.id))) notFound();
  return user;
}

/** Errores internos de Next que no son fallos (redirecciones, 404). */
const CONTROL_FLOW = /^(NEXT_REDIRECT|NEXT_NOT_FOUND|NEXT_HTTP_ERROR_FALLBACK|DYNAMIC_SERVER_USAGE|BAILOUT_TO_CLIENT_SIDE_RENDERING)/;

export type ErrorReport = {
  source: "servidor" | "navegador";
  message: string;
  stack?: string | null;
  path?: string | null;
  digest?: string | null;
  userAgent?: string | null;
  userId?: string | null;
  agencyId?: string | null;
};

/** Guarda (o suma) un error. Nunca lanza: registrar un fallo no puede provocar otro. */
export async function logError(r: ErrorReport): Promise<void> {
  try {
    const message = (r.message || "Error sin mensaje").slice(0, 1000);
    if (CONTROL_FLOW.test(message) || (r.digest && CONTROL_FLOW.test(r.digest))) return;
    const path = r.path ? r.path.split("?")[0].slice(0, 500) : null;
    const { error } = await createAdminClient().rpc("log_app_error", {
      p_fingerprint: fingerprint(r.source, message, path),
      p_source: r.source,
      p_message: message,
      p_stack: r.stack ?? null,
      p_path: path,
      p_digest: r.digest ?? null,
      p_user_agent: r.userAgent ?? null,
      p_user_id: r.userId ?? null,
      p_agency_id: r.agencyId ?? null,
    });
    if (error) console.error("backoffice: no se pudo guardar el error", error.message);
  } catch (e) {
    console.error("backoffice: no se pudo guardar el error", e);
  }
}

/** Quién hace la petición (si hay sesión): para atribuir errores y uso a una agencia. */
export async function who(): Promise<{ userId: string; email: string | null; agencyId: string | null } | null> {
  try {
    const user = await currentUser();
    if (!user) return null;
    const m = await getMembership(user.id, user.email ?? null);
    return { userId: user.id, email: user.email ?? null, agencyId: m?.agency.id ?? null };
  } catch {
    return null;
  }
}

/**
 * Apunta una página vista del panel. No cuenta las visitas de los superadmins
 * (para no mezclar el uso interno con el de las agencias).
 */
export async function trackView(path: string): Promise<void> {
  const section = sectionOf(path);
  if (!section) return;
  const w = await who();
  if (!w || (await isSuperadmin(w.userId))) return;
  const db = createAdminClient();
  const { error } = await db.from("app_events").insert({ user_id: w.userId, agency_id: w.agencyId, section });
  if (error) console.error("backoffice: no se pudo apuntar la visita", error.message);
  // Limpieza ocasional: se guardan 13 meses.
  if (Math.random() < 0.002) await db.from("app_events").delete().lt("at", new Date(Date.now() - 400 * 86_400_000).toISOString());
}

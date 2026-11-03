/* Reglas de cuentas y planes (puras: tienen tests). */

export type AccountType = "particular" | "agencia";

/** Cuenta de prueba de particular: informes completos gratis. */
export const FREE_REPORTS = 3;
/** Preguntas al asistente por informe (particulares). No se anuncia: controla el coste. */
export const REPORT_CHAT_LIMIT = 30;
/** Prueba de agencia. */
export const TRIAL_DAYS = 30;
export const TRIAL_ASSETS = 10;

const PLAN_ASSETS: Record<string, number | null> = { prueba: TRIAL_ASSETS, lite: 10, growth: 50, plus: null, piloto: null };

export type AgencyAccess = { writable: boolean; assetLimit: number | null; daysLeft: number | null; expired: boolean; plan: string };

/** Qué puede hacer una agencia según su plan. La prueba caducada deja el panel en solo lectura. */
export function agencyAccess(a: { plan: string; trial_ends_at?: string | null }, now = new Date()): AgencyAccess {
  const plan = a.plan || "piloto";
  const assetLimit = plan in PLAN_ASSETS ? PLAN_ASSETS[plan] : null;
  if (plan !== "prueba") return { writable: true, assetLimit, daysLeft: null, expired: false, plan };
  const ends = a.trial_ends_at ? new Date(a.trial_ends_at) : null;
  const ms = ends ? ends.getTime() - now.getTime() : 0;
  const expired = !ends || ms <= 0;
  return { writable: !expired, assetLimit, daysLeft: expired ? 0 : Math.ceil(ms / 86_400_000), expired, plan };
}

/** Fin de la prueba para una agencia que se da de alta hoy. */
export const trialEnd = (now = new Date()) => new Date(now.getTime() + TRIAL_DAYS * 86_400_000).toISOString();

/**
 * ¿Cuántos inmuebles nuevos entrarían? Los que llegan con una referencia del CRM ya existente
 * solo se actualizan y no cuentan contra el límite.
 */
export function newAssetsCount(rows: { external_ref?: string | null }[], existingRefs: Set<string>): number {
  const seen = new Set<string>();
  let n = 0;
  for (const r of rows) {
    const ref = r.external_ref?.trim();
    if (!ref) { n++; continue; }
    if (existingRefs.has(ref) || seen.has(ref)) continue;
    seen.add(ref);
    n++;
  }
  return n;
}

/** Destino tras entrar: cada tipo de cuenta a su sitio, aunque el enlace apunte al otro. */
export function landingFor(type: AccountType, next: string | null): string {
  const n = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  if (type === "agencia") return n && !n.startsWith("/cuenta") ? n : "/panel";
  if (n?.startsWith("/panel")) return "/cuenta?aviso=particular";
  return n && n !== "/" ? n : "/cuenta";
}

/** Ids de informes creados sin cuenta en este navegador (cookie), para poder reclamarlos al entrar. */
export const CLAIM_COOKIE = "ul_reports";
export function parseClaimCookie(v: string | undefined): string[] {
  return (v ?? "").split(",").map((s) => s.trim()).filter((s) => /^[0-9a-f-]{36}$/i.test(s)).slice(-10);
}
export function addToClaimCookie(v: string | undefined, id: string): string {
  return [...parseClaimCookie(v).filter((x) => x !== id), id].slice(-10).join(",");
}

import type { Role } from "./roles-core";
/* Avisos: qué situaciones generan un aviso y a quién le llega (puro: tiene tests). */
import type { Alert } from "./alerts";

export type NotifKind = "bloqueante" | "caducidad" | "plazo" | "rechazo" | "revision" | "agenda";
export type NotifLevel = "red" | "amber" | "info";

/** Tipos de aviso con su nombre (es, en) y para qué sirven. */
export const NOTIF_KINDS: Record<NotifKind, { es: string; en: string; hint_es: string; hint_en: string }> = {
  bloqueante: { es: "Alertas bloqueantes", en: "Blocking alerts", hint_es: "Algo impide vender o alquilar el inmueble.", hint_en: "Something prevents selling or renting the property." },
  caducidad: { es: "Caducidades", en: "Expiry dates", hint_es: "Documentos que caducan en 30 y en 7 días, o ya caducados.", hint_en: "Documents expiring in 30 and 7 days, or already expired." },
  plazo: { es: "Plazos legales", en: "Legal deadlines", hint_es: "Fianza en el Incasòl, actualización de la renta, fin del alquiler, escritura.", hint_en: "Incasòl deposit, rent update, end of tenancy, deed." },
  rechazo: { es: "Documentos rechazados", en: "Rejected documents", hint_es: "Un documento subido no era del inmueble o estaba incompleto.", hint_en: "An uploaded document wasn't for the property or was incomplete." },
  revision: { es: "Pendiente de revisar", en: "Awaiting review", hint_es: "Anuncios, contratos y datos que ha preparado la IA.", hint_en: "Listings, contracts and data prepared by the AI." },
  agenda: { es: "Agenda del día", en: "Today's agenda", hint_es: "Visitas y tareas programadas para hoy.", hint_en: "Visits and tasks scheduled for today." },
};
export const ALL_KINDS = Object.keys(NOTIF_KINDS) as NotifKind[];

export type Candidate = {
  key: string; kind: NotifKind; level: NotifLevel; title: string; body: string; href: string;
  assetId: string | null;
  /** Agente del inmueble (o autor de la tarea): decide si es «mío». */
  agentId: string | null;
  /** Quién lo originó (p. ej. quién subió el documento rechazado): también le llega como «suyo». */
  ownerId?: string | null;
};

export type AssetState = { id: string; label: string; agent_id: string | null; alerts: Alert[]; listing_generated_at?: string | null; listing_approved_at?: string | null };
export type NotifyState = {
  assets: AssetState[];
  contracts: { id: string; asset_id: string; kind: string; generated_at: string | null }[];
  reviewDocs: { id: string; asset_id: string; label: string }[];
  rejections: { id: string; asset_id: string | null; body: string; created_by: string | null }[];
  agenda: { id: string; asset_id: string | null; kind: string; body: string | null; time: string; created_by: string | null }[];
};

/** Plazos con fecha que merecen aviso (el resto de avisos ámbar del expediente no). */
const DEADLINES = new Set(["fianza-incasol", "actualizar-renta", "escritura", "fin-alquiler"]);

/** Días que quedan, del texto de la alerta: «… caduca el 2026-12-01 (en 12 días).» */
export function daysLeft(text: string): number | null {
  const m = text.match(/\(en (\d+) días?\)/);
  return m ? Number(m[1]) : null;
}

/** Todo lo que ahora mismo merece un aviso en la agencia. La clave hace que cada uno se avise una sola vez. */
export function candidates(s: NotifyState): Candidate[] {
  const out: Candidate[] = [];
  const byId = new Map(s.assets.map((a) => [a.id, a]));
  const href = (id: string, hash = "") => `/panel/inmuebles/${id}${hash}`;
  for (const a of s.assets) {
    for (const al of a.alerts ?? []) {
      const base = { title: a.label, body: al.text, href: href(a.id), assetId: a.id, agentId: a.agent_id };
      if (al.code.startsWith("caduca-")) {
        const d = daysLeft(al.text);
        if (d === null || d > 30) continue;
        const bucket = d <= 7 ? 7 : 30;
        out.push({ ...base, key: `cad:${a.id}:${al.code}:${bucket}`, kind: "caducidad", level: bucket === 7 ? "red" : "amber", href: href(a.id, "#documentos") });
      } else if (al.code.startsWith("caducado-")) {
        out.push({ ...base, key: `cad:${a.id}:${al.code}:0`, kind: "caducidad", level: al.level === "red" ? "red" : "amber", href: href(a.id, "#documentos") });
      } else if (al.level === "red") {
        out.push({ ...base, key: `red:${a.id}:${al.code}`, kind: "bloqueante", level: "red" });
      } else if (DEADLINES.has(al.code)) {
        out.push({ ...base, key: `plazo:${a.id}:${al.code}`, kind: "plazo", level: "amber" });
      }
    }
    if (a.listing_generated_at && !a.listing_approved_at) {
      out.push({ key: `rev:anuncio:${a.id}:${a.listing_generated_at}`, kind: "revision", level: "info", title: a.label, body: "Anuncio preparado: revísalo y apruébalo", href: href(a.id, "#anuncio"), assetId: a.id, agentId: a.agent_id });
    }
  }
  for (const c of s.contracts) {
    const a = byId.get(c.asset_id);
    if (!a) continue;
    out.push({ key: `rev:contrato:${c.id}:${c.generated_at ?? ""}`, kind: "revision", level: "info", title: a.label, body: `Contrato de ${c.kind === "arras" ? "arras" : "alquiler"} redactado: revísalo y valídalo`, href: `/panel/inmuebles/${a.id}/contratos/${c.id}`, assetId: a.id, agentId: a.agent_id });
  }
  for (const d of s.reviewDocs) {
    const a = byId.get(d.asset_id);
    if (!a) continue;
    out.push({ key: `rev:doc:${d.id}`, kind: "revision", level: "info", title: a.label, body: `${d.label}: confirma los datos extraídos`, href: href(a.id, "#documentos"), assetId: a.id, agentId: a.agent_id });
  }
  for (const r of s.rejections) {
    const a = r.asset_id ? byId.get(r.asset_id) : undefined;
    out.push({ key: `rej:${r.id}`, kind: "rechazo", level: "red", title: a?.label ?? "Documento rechazado", body: r.body, href: a ? href(a.id, "#documentos") : "/panel/inmuebles", assetId: a?.id ?? null, agentId: a?.agent_id ?? null, ownerId: r.created_by });
  }
  for (const g of s.agenda) {
    const a = g.asset_id ? byId.get(g.asset_id) : undefined;
    const what = g.kind === "visita" ? "Visita" : "Tarea";
    out.push({ key: `agenda:${g.id}`, kind: "agenda", level: "info", title: a?.label ?? `${what} de hoy`, body: `${what} a las ${g.time}${g.body ? ` · ${g.body}` : ""}`, href: a ? href(a.id, g.kind === "visita" ? "?vista=preparar" : "") : "/panel", assetId: a?.id ?? null, agentId: g.created_by });
  }
  return out;
}

export type Member = { user_id: string; role: Role };
export type Prefs = { scope: "mios" | "agencia" | null; kinds: string[] };

/** Alcance por defecto: quien administra ve toda la agencia; un agente, lo suyo (y lo que no tiene agente). */
export const defaultScope = (role: Member["role"]) => (role === "owner" || role === "admin" ? "agencia" : "mios");

/** Quién recibe un aviso, según su alcance y los tipos que ha elegido. */
export function recipients(c: Candidate, members: Member[], prefs: Map<string, Prefs>): string[] {
  return members.filter((m) => {
    const p = prefs.get(m.user_id);
    if (p && !p.kinds.includes(c.kind)) return false;
    const scope = p?.scope ?? defaultScope(m.role);
    if (scope === "agencia") return true;
    if (c.kind === "agenda") return c.agentId === m.user_id;
    return c.agentId === null || c.agentId === m.user_id || c.ownerId === m.user_id;
  }).map((m) => m.user_id);
}

/** Horas de descanso (21:00–8:00, hora de Madrid): las push se guardan para la mañana. */
export const isQuietHour = (hour: number) => hour >= 21 || hour < 8;

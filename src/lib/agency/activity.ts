/* Actividad del expediente: agenda, registros automáticos agrupados y revisiones pendientes (puro: tiene tests). */

export type Actor = "persona" | "ia" | "sistema";
export type Section = "documentacion" | "anuncio" | "contrato" | "informe" | "crm" | "importacion" | "multimedia" | "representacion";
export type ActivityItem = { id: string; kind: string; body: string; due_at: string | null; done_at: string | null; created_at: string; actor?: Actor | null; section?: string | null };

/**
 * Lo que se anota después de hacerlo queda hecho. Solo una visita o tarea con fecha futura
 * queda en la agenda, pendiente de marcar como «Hecha».
 */
export function initialDoneAt(kind: string, dueAt: string | null, now = new Date()): string | null {
  if ((kind === "tarea" || kind === "visita") && dueAt && new Date(dueAt) > now) return null;
  return (dueAt && new Date(dueAt) <= now ? new Date(dueAt) : now).toISOString();
}

export const isScheduled = (a: ActivityItem) => (a.kind === "tarea" || a.kind === "visita") && !a.done_at && !!a.due_at;
export const isOverdue = (a: ActivityItem, now = new Date()) => isScheduled(a) && new Date(a.due_at!) < now;

/** Documentos con datos monetarios, personales o financieros: se revisan antes de usarlos. */
const SENSITIVE_KINDS = new Set(["nota_simple", "ibi", "deudas", "actas"]);
const MONEY_KEY = /importe|valor|cuota|precio|derrama|deuda|saldo|renta|ingres/i;
export function isSensitiveDoc(kind: string, datos: Record<string, unknown> = {}): boolean {
  if (SENSITIVE_KINDS.has(kind)) return true;
  return Object.entries(datos).some(([k, v]) => MONEY_KEY.test(k) && v != null && v !== "");
}

const day = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });

export type TimelineEntry =
  | { type: "item"; item: ActivityItem }
  | { type: "group"; key: string; section: string; title: string; at: string; items: ActivityItem[] };

/** Título que resume lo que han hecho los agentes de IA y el sistema en una sección ese día. */
export function groupTitle(section: string, items: ActivityItem[], ctx: { docsComplete?: boolean } = {}): string {
  const has = (re: RegExp) => items.some((i) => re.test(i.body));
  const n = items.length;
  switch (section) {
    case "documentacion": {
      const read = items.filter((i) => /^Le[íi]d/.test(i.body)).length;
      const rejected = items.filter((i) => /^Documento rechazado/.test(i.body)).length;
      const deleted = items.filter((i) => /^Archivo borrado/.test(i.body)).length;
      if (ctx.docsComplete && read) return "Documentación completa recopilada";
      const parts = [
        read && `${read} documento${read === 1 ? "" : "s"} leído${read === 1 ? "" : "s"}`,
        rejected && `${rejected} rechazado${rejected === 1 ? "" : "s"}`,
        deleted && `${deleted} archivo${deleted === 1 ? "" : "s"} borrado${deleted === 1 ? "" : "s"}`,
      ].filter(Boolean);
      if (!parts.length) return ctx.docsComplete ? "Documentación completa recopilada" : "Documentación revisada";
      return read ? `Documentación recopilada: ${parts.join(", ")}` : `Documentación: ${parts.join(", ")}`;
    }
    case "anuncio": return has(/aprobado/i) ? "Anuncio preparado y aprobado" : "Anuncio preparado en castellano, catalán e inglés";
    case "contrato": return has(/firmado/i) ? "Contrato firmado" : has(/validado/i) ? "Contrato redactado y validado" : has(/anulado/i) ? "Contrato anulado" : "Contrato redactado por el agente";
    case "informe": return "Informe del inmueble generado con fuentes oficiales";
    case "importacion": return "Inmueble importado desde el CRM";
    case "representacion": return has(/presentado|recibida/i) ? "Trámites ante organismos públicos actualizados" : has(/verificada/i) ? "Autorización de representación verificada" : "Autorización de representación en curso";
    case "multimedia": {
      const del = items.filter((i) => /^Archivo borrado/.test(i.body)).length;
      const f = items.filter((i) => /^Foto/.test(i.body)).length, v = items.filter((i) => /^Vídeo/.test(i.body)).length;
      const other = n - f - v - del;
      const added = [f && `${f} foto${f === 1 ? "" : "s"}`, v && `${v} vídeo${v === 1 ? "" : "s"}`, other > 0 && `${other} archivo${other === 1 ? "" : "s"}`].filter(Boolean).join(", ");
      const removed = del ? `${del} archivo${del === 1 ? "" : "s"} borrado${del === 1 ? "" : "s"}` : "";
      if (!added) return `Multimedia: ${removed}`;
      return `Multimedia añadida: ${added}${removed ? `; ${removed}` : ""}`;
    }
    default: return `CRM actualizado: ${n} cambio${n === 1 ? "" : "s"}`;
  }
}

/**
 * Línea de tiempo compacta: lo manual se muestra tal cual; lo automático (IA y sistema) se agrupa
 * por sección y día con un título descriptivo y el detalle desplegable.
 */
export function compileTimeline(items: ActivityItem[], ctx: { docsComplete?: boolean } = {}): TimelineEntry[] {
  const out: TimelineEntry[] = [];
  const groups = new Map<string, Extract<TimelineEntry, { type: "group" }>>();
  const sorted = [...items].sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const it of sorted) {
    const auto = it.actor === "ia" || it.actor === "sistema" || it.kind === "sistema";
    if (!auto) { out.push({ type: "item", item: it }); continue; }
    const section = it.section ?? "crm";
    const key = `${section}:${day(it.created_at)}`;
    const g = groups.get(key);
    if (g) g.items.push(it);
    else {
      const ng = { type: "group" as const, key, section, title: "", at: it.created_at, items: [it] };
      groups.set(key, ng);
      out.push(ng);
    }
  }
  for (const g of groups.values()) g.title = groupTitle(g.section, g.items, g.section === "documentacion" ? ctx : {});
  return out;
}

export type PendingReview = { kind: "anuncio" | "contrato" | "documento"; label: string; href: string };

/** Lo que han preparado los agentes de IA y espera la revisión de una persona. */
export function pendingReviews(assetId: string, input: {
  listing?: { approved_at?: string | null } | null;
  contracts?: { id: string; kind: string; status: string; body: string | null }[];
  docs?: { id: string; kind: string; needs_review?: boolean | null; reviewed_at?: string | null }[];
  docLabel?: (kind: string) => string;
}): PendingReview[] {
  const out: PendingReview[] = [];
  const base = `/panel/inmuebles/${assetId}`;
  if (input.listing && !input.listing.approved_at) out.push({ kind: "anuncio", label: "Anuncio preparado: revísalo y apruébalo", href: `${base}#anuncio` });
  for (const c of input.contracts ?? []) if (c.status === "borrador" && c.body) out.push({ kind: "contrato", label: `Contrato de ${c.kind === "arras" ? "arras" : "alquiler"} redactado: revísalo y valídalo`, href: `${base}/contratos/${c.id}` });
  for (const d of input.docs ?? []) if (d.needs_review && !d.reviewed_at) out.push({ kind: "documento", label: `${input.docLabel?.(d.kind) ?? d.kind}: confirma los datos extraídos`, href: `${base}#documentos` });
  return out;
}

/**
 * Lectura de correos de la bandeja de la agencia: cabeceras, texto y si es una solicitud de un portal.
 * Funciones puras (sin red): se prueban en parse.test.ts. El cuerpo del correo no se guarda en la base de datos.
 */

export type GmailPart = { mimeType?: string; filename?: string; headers?: { name: string; value: string }[]; body?: { data?: string; size?: number; attachmentId?: string }; parts?: GmailPart[] };
export type GmailMessage = { id: string; threadId?: string; internalDate?: string; snippet?: string; labelIds?: string[]; payload?: GmailPart };

export type Mail = { id: string; threadId: string | null; messageId: string | null; from: { name: string | null; email: string | null }; replyTo: string | null; subject: string; date: string | null; text: string; attachments: { name: string; mime: string; id: string }[] };

const b64 = (s: string) => Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8");

/** «Laura Gómez <laura@x.es>» → { name, email } */
export function parseAddress(v: string | null | undefined): { name: string | null; email: string | null } {
  if (!v) return { name: null, email: null };
  const m = v.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || null, email: m[2].trim().toLowerCase() };
  const e = v.match(/[^\s<>",;]+@[^\s<>",;]+/);
  return { name: null, email: e ? e[0].toLowerCase() : null };
}

/** HTML → texto legible (sin etiquetas, con saltos de línea en bloques). */
export function htmlToText(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|tr|li|h\d)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export function parseGmail(m: GmailMessage): Mail {
  const headers = new Map<string, string>();
  for (const h of m.payload?.headers ?? []) headers.set(h.name.toLowerCase(), h.value);
  let plain = "", html = "";
  const attachments: Mail["attachments"] = [];
  const walk = (p?: GmailPart) => {
    if (!p) return;
    if (p.filename && p.body?.attachmentId) attachments.push({ name: p.filename, mime: p.mimeType ?? "", id: p.body.attachmentId });
    else if (p.mimeType === "text/plain" && p.body?.data && !plain) plain = b64(p.body.data);
    else if (p.mimeType === "text/html" && p.body?.data && !html) html = b64(p.body.data);
    p.parts?.forEach(walk);
  };
  walk(m.payload);
  return {
    id: m.id, threadId: m.threadId ?? null, messageId: headers.get("message-id") ?? null,
    from: parseAddress(headers.get("from")), replyTo: parseAddress(headers.get("reply-to")).email,
    subject: headers.get("subject") ?? "", date: m.internalDate ? new Date(Number(m.internalDate)).toISOString() : null,
    text: (plain || htmlToText(html) || m.snippet || "").slice(0, 20000), attachments,
  };
}

/** Portales que envían solicitudes de interesados. El dominio del remitente basta para reconocerlos. */
export const PORTAL_DOMAINS: Record<string, string> = {
  "idealista.com": "Idealista", "fotocasa.es": "Fotocasa", "habitaclia.com": "habitaclia", "pisos.com": "pisos.com",
  "yaencontre.com": "yaencontre", "milanuncios.com": "Milanuncios", "kyero.com": "Kyero", "thinkspain.com": "thinkSPAIN", "spainhouses.net": "Spainhouses",
};
const domainOf = (email: string | null) => (email ? email.split("@")[1] ?? "" : "");
export function portalOf(email: string | null): string | null {
  const d = domainOf(email);
  const hit = Object.keys(PORTAL_DOMAINS).find((k) => d === k || d.endsWith(`.${k}`));
  return hit ? PORTAL_DOMAINS[hit] : null;
}

const EMAIL = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const PHONE = /(?:\+|00)?\s?(?:34[\s.-]?)?[6789](?:[\s.-]?\d){8}\b/g;
const NOREPLY = /no-?reply|noreply|notificacion|notification|mailer|bounce/i;

/** Contacto y mensaje de un correo de portal (o de un interesado que escribe directamente). */
export function extractLead(mail: Mail, knownRefs: string[] = []) {
  const portal = portalOf(mail.from.email);
  const text = mail.text;
  const line = (label: RegExp) => text.match(new RegExp(`(?:^|\\n)\\s*(?:${label.source})\\s*[:：]\\s*(.+)`, "i"))?.[1]?.trim() ?? null;
  const emails = (text.match(EMAIL) ?? []).map((e) => e.toLowerCase()).filter((e) => !portalOf(e) && !NOREPLY.test(e));
  const email = (mail.replyTo && !portalOf(mail.replyTo) && !NOREPLY.test(mail.replyTo) ? mail.replyTo : null) ?? line(/e-?mail|correo/)?.match(EMAIL)?.[0]?.toLowerCase() ?? emails[0] ?? (portal ? null : mail.from.email);
  const phoneRaw = line(/tel[eé]fono|m[oó]vil|phone/) ?? text.match(PHONE)?.[0] ?? null;
  const phone = phoneRaw ? phoneRaw.replace(/[^\d+]/g, "").replace(/^0034/, "+34") : null;
  const name = line(/nombre|name/) ?? (portal ? null : mail.from.name);
  const message = line(/mensaje|message|comentario/) ?? null;
  const refLine = line(/ref(?:erencia)?\.?|referencia del anuncio|reference/);
  const ref = knownRefs.find((r) => r && (refLine?.includes(r) || new RegExp(`\\b${r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text))) ?? refLine ?? null;
  return { portal, name, email, phone, message, ref, complete: !!(name && (email || phone)) };
}

/** ¿Es una solicitud de un interesado? Portal conocido, o alguien que pregunta por un inmueble de la cartera. */
export function classify(mail: Mail, knownRefs: string[] = []): "portal" | "interesado" | "otro" {
  if (portalOf(mail.from.email)) return "portal";
  const t = `${mail.subject}\n${mail.text}`.toLowerCase();
  const asks = /(interesad|visita|disponible|alquiler|alquilar|comprar|piso|inmueble|anuncio|interested|viewing|flat|apartment)/.test(t);
  const mentionsRef = knownRefs.some((r) => r && t.includes(r.toLowerCase()));
  return asks && (mentionsRef || /(piso|anuncio|inmueble|flat|apartment)/.test(t)) ? "interesado" : "otro";
}

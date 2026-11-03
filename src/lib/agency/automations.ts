/* Automatizaciones del expediente sin IA (puras: tienen tests). */
import { checklist, DOC_LABEL, type AgencyDoc, type DocKind, type Operation } from "./alerts";

export type ListingLang = "es" | "ca" | "en";
export type Listing = {
  es: { title: string; description: string };
  ca: { title: string; description: string };
  en: { title: string; description: string };
  facts: { label: string; value: string; source: string }[];
  warnings: string[];
  generated_at: string;
  approved_at?: string | null;
  approved_by?: string | null;
};

/** Avisos que el anuncio debe cumplir, calculados con los datos del expediente. */
export function listingWarnings(input: { ceeLetter: string | null; advertisedM2: number | null; catastroM2: number | null; price: number | null }): string[] {
  const w: string[] = [];
  if (!input.ceeLetter) w.push("Falta la letra del certificado energético: es obligatoria en todo anuncio de venta o alquiler (RD 390/2021). Añade el certificado al expediente.");
  if (input.advertisedM2 && input.catastroM2 && input.advertisedM2 > input.catastroM2 * 1.02) w.push(`Los ${input.advertisedM2} m² anunciados superan los ${input.catastroM2} m² construidos del Catastro. Revisa la superficie o indica que son construidos con zonas comunes.`);
  if (!input.price) w.push("Sin precio: el anuncio se publicará sin importe.");
  return w;
}

/** Letra energética conocida: del certificado leído o, si no, del informe. */
export function ceeLetterFrom(docs: AgencyDoc[], reportCeeDetail?: string | null): string | null {
  const cee = [...docs].filter((d) => d.kind === "cee").sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
  const fromDoc = cee?.extracted?.datos?.letra_consumo;
  if (typeof fromDoc === "string" && /^[A-G]$/i.test(fromDoc.trim())) return fromDoc.trim().toUpperCase();
  const m = reportCeeDetail?.match(/\bletra\s+([A-G])\b/i);
  return m ? m[1].toUpperCase() : null;
}

/** Documentos que faltan o han caducado para la operación (y los que se piden para contratar). */
export function missingDocs(operation: Operation | null, docs: AgencyDoc[], today = new Date()): { kind: DocKind; label: string; reason: string }[] {
  return checklist(operation, docs, today)
    .filter((d) => (d.status === "falta" && (d.required || ["nota_simple", "ibi", "deudas"].includes(d.kind))) || d.status === "caducado")
    .filter((d) => operation === "venta" || !["deudas", "actas"].includes(d.kind))
    .map((d) => ({ kind: d.kind, label: DOC_LABEL[d.kind], reason: d.status === "caducado" ? "está caducado" : d.why ?? "lo necesitamos para el expediente" }));
}

/** Mensaje para pedir la documentación al propietario (correo o WhatsApp). */
export function docRequestMessage(input: { agency: string; agent?: string | null; owner?: string | null; address: string; items: { label: string; reason: string }[] }): string {
  const hi = input.owner ? `Hola, ${input.owner.split(" ")[0]}:` : "Hola:";
  const lines = input.items.map((i) => `- ${i.label}${i.reason ? ` (${i.reason.replace(/\.$/, "").replace(/^./, (c) => c.toLowerCase())})` : ""}`);
  return [
    hi,
    "",
    `Para seguir con la comercialización de ${input.address} necesitamos los siguientes documentos:`,
    "",
    ...lines,
    "",
    "Puedes enviárnoslos respondiendo a este mensaje, en PDF o con una foto legible. Si alguno no lo tienes, dínoslo y te ayudamos a pedirlo.",
    "",
    "Gracias,",
    input.agent ? `${input.agent} · ${input.agency}` : input.agency,
  ].join("\n");
}

/** Enlace de WhatsApp con el mensaje ya escrito (sin API: abre la app del agente). */
export function whatsappLink(phone: string | null | undefined, text: string): string {
  const digits = (phone ?? "").replace(/[^\d]/g, "");
  const num = digits.length === 9 ? `34${digits}` : digits;
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
}

export function mailtoLink(email: string | null | undefined, subject: string, body: string): string {
  return `mailto:${encodeURIComponent(email ?? "")}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** Normaliza teléfono y email para detectar contactos duplicados. */
export const normPhone = (p?: string | null) => {
  const d = (p ?? "").replace(/[^\d]/g, "");
  return d.length === 11 && d.startsWith("34") ? d.slice(2) : d || null;
};
export const normEmail = (e?: string | null) => (e ?? "").trim().toLowerCase() || null;

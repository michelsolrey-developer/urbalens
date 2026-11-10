/**
 * ¿Es este documento de este inmueble y está completo? Comprobación determinista (sin IA) de lo que
 * el lector ha extraído frente a los datos del expediente. Pura: tiene tests.
 *
 *  - «invalido»: es de otra finca, otra vivienda u otro municipio, o está incompleto. No entra en el expediente.
 *  - «dudoso»: no trae nada con lo que comprobarlo (ni referencia catastral ni dirección). Se guarda pendiente de revisar.
 *  - «valido»: al menos un dato identifica el inmueble y ninguno lo contradice.
 */

export type DocIdent = { direccion?: string | null; municipio?: string | null; codigo_postal?: string | null; planta?: string | null; puerta?: string | null; referencia_catastral?: string | null; finca_registral?: string | null };
export type DocCompleteness = { completo?: boolean | null; faltan?: string[] };
export type AssetIdent = { address?: string | null; floor?: string | null; door?: string | null; refs?: (string | null | undefined)[]; city?: string | null };
export type Verdict = { status: "valido" | "dudoso" | "invalido"; reasons: string[]; matched: string[] };

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const cleanRef = (r: string | null | undefined) => (r ?? "").replace(/[\s-]/g, "").toUpperCase();

/** Palabras que no distinguen una calle de otra. */
const STOP = new Set(["c", "cl", "calle", "carrer", "carrero", "av", "avda", "avinguda", "avenida", "pg", "pº", "passeig", "paseo", "pl", "plaza", "placa", "ronda", "rbla", "rambla", "via", "travessera", "travesia", "gran", "de", "del", "la", "las", "el", "els", "les", "los", "d", "l", "i", "y", "n", "no", "num", "numero", "bcn", "barcelona", "esc", "escalera", "escala", "bloque", "bl"]);

/** Calle (palabras significativas) y número de portal de una dirección. */
export function parseAddress(a: string | null | undefined): { words: string[]; number: string | null } {
  const t = plain(a ?? "").replace(/[,.;:()/º°ª]/g, " ").replace(/['’`]/g, " ");
  const m = /\b(\d{1,4})\s*([a-z])?\b/.exec(t);
  const before = m ? t.slice(0, m.index) : t;
  const words = before.split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
  return { words, number: m ? `${m[1]}${m[2] && m[2].length === 1 && !/[ºª]/.test(m[2]) ? m[2] : ""}`.replace(/[^0-9a-z]/g, "") : null };
}

/** «3º», «3», «tercera» → «3»; «principal», «pral.», «pr» → «pr»; «bajos», «bj» → «bj»; «ático» → «at». */
export function normFloor(f: string | null | undefined): string | null {
  const t = plain(f ?? "").replace(/[º°ª.]/g, "").trim();
  if (!t) return null;
  if (/^(pr|pral|principal)/.test(t)) return "pr";
  if (/^(bj|baj|bajo|bajos|baixos|planta baja|pb)/.test(t)) return "bj";
  if (/^(en|entl|entlo|entresuelo|entresol)/.test(t)) return "en";
  if (/^(at|atic|atico|sobreatico|sat)/.test(t)) return t.startsWith("s") ? "sat" : "at";
  const words: Record<string, string> = { primero: "1", primera: "1", primer: "1", segundo: "2", segunda: "2", tercero: "3", tercera: "3", cuarto: "4", cuarta: "4", quinto: "5", quinta: "5", sexto: "6", sexta: "6", septimo: "7", octavo: "8", noveno: "9", decimo: "10" };
  const n = /-?\d+/.exec(t)?.[0];
  return n ?? words[t.split(/\s+/)[0]] ?? t;
}
const ORDINAL: Record<string, string> = { primero: "1", primera: "1", primer: "1", segundo: "2", segunda: "2", tercero: "3", tercera: "3", cuarto: "4", cuarta: "4", quinto: "5", quinta: "5", sexto: "6", sexta: "6", septimo: "7", septima: "7", octavo: "8", octava: "8", noveno: "9", novena: "9", decimo: "10", decima: "10", unica: "u", unico: "u" };
/** «1ª», «primera», «puerta 1» → «1»; «A» → «a»; «izquierda» → «izq». */
export function normDoor(d: string | null | undefined): string | null {
  const t = plain(d ?? "").replace(/[º°ª.]/g, "").replace(/^(puerta|porta|pta)\s*/, "").trim();
  if (!t) return null;
  if (/^\d+$/.test(t)) return String(Number(t));
  const first = t.split(/\s+/)[0];
  if (ORDINAL[first]) return ORDINAL[first];
  if (/^(izq|izquierda|esquerra|esq)/.test(t)) return "izq";
  if (/^(dcha|der|derecha|dreta)/.test(t)) return "dcha";
  return t;
}

/** ¿Es la misma calle? Mismas palabras (con tolerancia a abreviaturas) o una abreviada de la otra («Claris» / «Pau Claris»). */
function sameStreet(a: string[], b: string[]): boolean | null {
  if (!a.length || !b.length) return null;
  const eq = (x: string, y: string) => x === y || (x.length > 4 && y.length > 4 && (x.startsWith(y) || y.startsWith(x)));
  const shared = a.filter((w) => b.some((x) => eq(w, x))).length;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  const subset = short.every((w) => long.some((x) => eq(w, x)));
  return (subset && long.length <= 2) || shared / Math.max(a.length, b.length) >= 0.6;
}

export function verifyDocument(ident: DocIdent | null | undefined, completeness: DocCompleteness | null | undefined, asset: AssetIdent, extraRef?: string | null): Verdict {
  const reasons: string[] = [], matched: string[] = [];
  let contradicts = false;
  const id = ident ?? {};

  // 1) Referencia catastral: 14 primeros caracteres = finca; los 20 = vivienda concreta.
  const docRef = cleanRef(id.referencia_catastral || extraRef);
  const assetRefs = (asset.refs ?? []).map(cleanRef).filter((r) => r.length >= 14);
  if (docRef.length >= 14 && assetRefs.length) {
    if (!assetRefs.some((r) => r.slice(0, 14) === docRef.slice(0, 14))) { contradicts = true; reasons.push(`La referencia catastral del documento (${docRef}) es de otra finca: la de este inmueble es ${assetRefs[0]}.`); }
    else if (docRef.length === 20 && assetRefs.some((r) => r.length === 20) && !assetRefs.some((r) => r === docRef)) { contradicts = true; reasons.push(`La referencia catastral del documento (${docRef}) es de otra vivienda del mismo edificio: la de este inmueble es ${assetRefs.find((r) => r.length === 20)}.`); }
    else matched.push("referencia catastral");
  }

  // 2) Dirección: calle, número, planta y puerta.
  const da = parseAddress(id.direccion), aa = parseAddress(asset.address);
  const same = sameStreet(da.words, aa.words);
  if (same !== null) {
    if (!same) { contradicts = true; reasons.push(`La dirección del documento («${id.direccion}») no coincide con la del inmueble («${asset.address}»).`); }
    else if (da.number && aa.number && da.number.replace(/\D/g, "") !== aa.number.replace(/\D/g, "")) { contradicts = true; reasons.push(`El número del documento (${da.number}) no es el del inmueble (${aa.number}).`); }
    else matched.push("dirección");
  }
  const df = normFloor(id.planta), af = normFloor(asset.floor);
  if (df && af && df !== af) { contradicts = true; reasons.push(`Es de otra planta (${id.planta}); el inmueble está en la ${asset.floor}.`); }
  const dd = normDoor(id.puerta), ad = normDoor(asset.door);
  if (dd && ad && dd !== ad) { contradicts = true; reasons.push(`Es de otra puerta (${id.puerta}); la del inmueble es la ${asset.door}.`); }

  // 3) Municipio (si el expediente lo conoce).
  const city = plain(asset.city ?? "");
  const dm = plain(id.municipio ?? "").trim();
  if (dm && city && !dm.includes(city) && !city.includes(dm)) { contradicts = true; reasons.push(`El documento es de ${id.municipio}, no de ${asset.city}.`); }

  // 4) Completo.
  const incomplete = completeness?.completo === false;
  if (incomplete) reasons.push(`El documento está incompleto${completeness?.faltan?.length ? `: falta ${completeness.faltan.join(", ")}` : ""}.`);

  if (contradicts || incomplete) return { status: "invalido", reasons, matched };
  if (!matched.length) return { status: "dudoso", reasons: ["No trae la referencia catastral ni la dirección del inmueble: no se puede comprobar que sea de este inmueble."], matched };
  return { status: "valido", reasons: [], matched };
}

/** Texto con el que queda marcado un archivo rechazado (y que el chat reconoce). */
export const REJECT_PREFIX = "Documento rechazado: ";

/** Línea de actividad de un documento rechazado (y que no se ha guardado). */
export const rejectionBody = (label: string, reasons: string[], fileName?: string | null) =>
  `Documento rechazado y no guardado (${label}${fileName ? ` · ${fileName}` : ""}): ${reasons.join(" ")}`;

/** Lee esa línea: nombre del archivo y motivos. */
export function parseRejection(body: string): { label: string; fileName: string | null; reasons: string } | null {
  const m = /^Documento rechazado(?: y no guardado)? \((.+?)(?: · (.+))?\): (.+)$/s.exec(body);
  return m ? { label: m[1], fileName: m[2] ?? null, reasons: m[3] } : null;
}

/** Días que se mantiene la alerta de un documento rechazado si no se sube el correcto. */
export const REJECT_ALERT_DAYS = 30;

/**
 * Alerta del expediente por cada tipo de documento rechazado recientemente, salvo que después se haya
 * guardado uno válido de ese tipo. Los motivos no van en la alerta: los explica el asistente.
 */
export function rejectionAlerts(
  logs: { body: string; created_at: string }[],
  docs: { kind: string; created_at: string }[],
  labels: Record<string, string>,
  now = new Date(),
): { level: "amber"; code: string; text: string; doc?: string }[] {
  const byLabel = new Map(Object.entries(labels).map(([k, v]) => [v, k]));
  const latest = new Map<string, string>();
  for (const l of logs) {
    const r = parseRejection(l.body);
    if (!r) continue;
    if (now.getTime() - new Date(l.created_at).getTime() > REJECT_ALERT_DAYS * 86_400_000) continue;
    const kind = byLabel.get(r.label) ?? r.label;
    if (!latest.has(kind) || latest.get(kind)! < l.created_at) latest.set(kind, l.created_at);
  }
  const out: { level: "amber"; code: string; text: string; doc?: string }[] = [];
  for (const [kind, at] of latest) {
    if (docs.some((d) => d.kind === kind && d.created_at > at)) continue;
    const label = labels[kind] ?? kind;
    out.push({ level: "amber", code: `rechazado-${kind}`, text: `${label}: documento rechazado, no es de este inmueble o está incompleto. No se ha guardado. Pregunta al asistente por qué y sube el correcto.`, ...(labels[kind] ? { doc: kind } : {}) });
  }
  return out;
}

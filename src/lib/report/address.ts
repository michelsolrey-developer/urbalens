/**
 * La dirección tal como la escribe el Catastro («CL TAULAT 57 Pl:02 Pt:01 08005 BARCELONA (BARCELONA)») pasada a
 * algo que se lee: «Calle Taulat 57, 2.º 1.ª» y debajo «08005 Barcelona». Si no se reconoce el formato, se devuelve
 * tal cual en la primera línea.
 */
import type { Lang } from "@/i18n/core";

const VIA: Record<string, [string, string]> = {
  CL: ["Calle", "Calle"], CR: ["Carretera", "Carretera"], AV: ["Avenida", "Avenida"], PZ: ["Plaza", "Plaza"], PS: ["Paseo", "Paseo"],
  RB: ["Rambla", "Rambla"], TR: ["Travesía", "Travesía"], PJ: ["Pasaje", "Pasaje"], RD: ["Ronda", "Ronda"], GV: ["Gran Vía", "Gran Vía"],
  CM: ["Camino", "Camino"], UR: ["Urbanización", "Urbanización"], BO: ["Barrio", "Barrio"], CT: ["Carretera", "Carretera"], PG: ["Polígono", "Polígono"],
  BJ: ["Bajada", "Bajada"], CJ: ["Callejón", "Callejón"], GL: ["Glorieta", "Glorieta"], AL: ["Alameda", "Alameda"], PQ: ["Parque", "Parque"],
  VR: ["Vereda", "Vereda"], CU: ["Cuesta", "Cuesta"], PA: ["Pasaje", "Pasaje"], PL: ["Plaza", "Plaza"], CA: ["Calle", "Calle"],
};
const SMALL = new Set(["de", "del", "la", "las", "los", "el", "i", "y", "d", "l", "dels", "les", "en", "a"]);

/** «SANT CUGAT DEL VALLES» → «Sant Cugat del Valles»; «D'ARAGO» → «d'Arago». */
export function titleCase(s: string): string {
  return s.toLowerCase().split(/(\s+|-)/).map((w, i) => {
    if (/^\s+$|^-$/.test(w)) return w;
    const ap = /^([dl])['’](.+)$/.exec(w);
    if (ap) return `${i ? ap[1] : ap[1].toUpperCase()}'${ap[2].charAt(0).toUpperCase()}${ap[2].slice(1)}`;
    if (i && SMALL.has(w)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join("");
}

function floorLabel(v: string, lang: Lang): string {
  const en = lang === "en";
  const u = v.toUpperCase();
  if (/^(BJ|00?|B)$/.test(u)) return en ? "ground floor" : "bajos";
  if (u === "EN" || u === "ENT") return en ? "mezzanine" : "entresuelo";
  if (u === "PR" || u === "PRL") return en ? "first (principal)" : "principal";
  if (u === "AT") return en ? "attic" : "ático";
  if (u === "SA" || u === "SAT") return en ? "upper attic" : "sobreático";
  if (/^-\d+$|^S\d?$|^ST$/.test(u)) return en ? "basement" : "sótano";
  const n = Number(u);
  return Number.isFinite(n) && n > 0 ? (en ? `floor ${n}` : `${n}.º`) : u;
}
function doorLabel(v: string, lang: Lang): string {
  const n = Number(v);
  if (Number.isFinite(n) && n > 0) return lang === "en" ? `door ${n}` : `${n}.ª`;
  const u = v.toUpperCase();
  if (u === "IZ") return lang === "en" ? "left" : "izquierda";
  if (u === "DR" || u === "DE") return lang === "en" ? "right" : "derecha";
  if (u === "CE" || u === "CT") return lang === "en" ? "centre" : "centro";
  return lang === "en" ? `door ${u}` : `puerta ${u}`;
}

export type AddressParts = { line: string; place: string | null };

export function readableAddress(raw: string | null | undefined, lang: Lang = "es"): AddressParts {
  const s = (raw ?? "").replace(/\s+/g, " ").trim();
  // Tipo de vía, nombre, número; luego Es:/Pl:/Pt:; luego CP, municipio y (provincia).
  const m = /^([A-Z]{2})\s+(.+?)\s+(\d+[A-Z]?|S\/N)\b(.*?)(?:\s+(\d{5})\s+(.+?))?(?:\s+\(([^)]+)\))?$/i.exec(s);
  if (!m || !VIA[m[1].toUpperCase()]) return { line: s, place: null };
  const [, via, name, num, rest, cp, muni, prov] = m;
  const bits: string[] = [];
  const es = /Es:\s*([^\s]+)/i.exec(rest)?.[1];
  const pl = /Pl:\s*([^\s]+)/i.exec(rest)?.[1];
  const pt = /Pt:\s*([^\s]+)/i.exec(rest)?.[1];
  if (es && !/^(1|T)$/i.test(es)) bits.push(lang === "en" ? `staircase ${es}` : `escalera ${es}`);
  if (pl) bits.push(floorLabel(pl, lang));
  if (pt) bits.push(doorLabel(pt, lang));
  // Tras el tipo de vía, «de», «del», «la»… van en minúscula: «Calle de Sant Joan», no «Calle De Sant Joan».
  const street = `${VIA[via.toUpperCase()][lang === "en" ? 1 : 0]} ${titleCase(name).replace(/^(\S+)/, (w) => (SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w))} ${num.toUpperCase() === "S/N" ? "s/n" : Number(num) || num}`;
  const town = muni ? titleCase(muni) : null;
  const province = prov ? titleCase(prov) : null;
  const place = town ? [cp, town].filter(Boolean).join(" ") + (province && province.toLowerCase() !== town.toLowerCase() ? ` (${province})` : "") : null;
  return { line: bits.length ? `${street}, ${bits.join(" ")}` : street, place };
}

const NAMED: Record<string, string> = { Bajos: "BJ", Principal: "PR", Entresuelo: "EN", Ático: "AT", Sobreático: "SA", Sótano: "ST", Semisótano: "SS" };

/**
 * La etiqueta de un inmueble del Catastro («Escalera 1 · Planta 3 · Puerta 2», «Planta 02, puerta 01») como la diría
 * una persona: «escalera 1 · 3.º 2.ª». Si no se reconoce, se devuelve tal cual.
 */
export function unitPlain(label: string, lang: Lang = "es"): string {
  if (/^Inmueble único/i.test(label)) return lang === "en" ? "Single unit in the building" : "Único inmueble de la finca";
  let stair: string | null = null, floor: string | null = null, door: string | null = null;
  for (const raw of label.split(/\s*[·,]\s*/)) {
    const p = raw.trim();
    let m: RegExpExecArray | null;
    if ((m = /^escalera\s+(.+)$/i.exec(p))) stair = m[1];
    else if ((m = /^planta\s+(.+)$/i.exec(p))) floor = floorLabel(m[1].replace(/^0+(?=\d)/, ""), lang);
    else if ((m = /^sótano\s+(\d+)$/i.exec(p))) floor = lang === "en" ? `basement ${m[1]}` : `sótano ${m[1]}`;
    else if ((m = /^puerta\s+(.+)$/i.exec(p))) door = doorLabel(m[1].replace(/^0+(?=\d)/, ""), lang);
    else if (NAMED[p]) floor = floorLabel(NAMED[p], lang) === NAMED[p] ? p.toLowerCase() : floorLabel(NAMED[p], lang);
    else return label;
  }
  const where = [floor, door].filter(Boolean).join(" ");
  const out = [stair && (lang === "en" ? `staircase ${stair}` : `escalera ${stair}`), where].filter(Boolean).join(" · ");
  return out ? out.charAt(0).toUpperCase() + out.slice(1) : label;
}

/**
 * Entiende una petición de informe escrita o dictada: «Calle Mallorca 220, tercero primera, 389.000 euros, para comprar».
 * Saca dirección, planta, puerta, precio, metros y operación sin llamar a ningún servicio. Si lo que queda no parece
 * una dirección, `needsHelp` avisa para pedir ayuda a la IA (/api/reports/understand).
 */
export type Kind = "compra" | "alquiler";
export type ParsedRequest = { query: string; floor?: string; door?: string; price?: string; advertisedM2?: string; kind?: Kind };

const ORD: Record<string, string> = {
  bajo: "0", baja: "0", bajos: "0", entresuelo: "EN", principal: "PR", atico: "AT", ático: "AT", sobreatico: "SA", sobreático: "SA",
  primero: "1", primera: "1", segundo: "2", segunda: "2", tercero: "3", tercera: "3", cuarto: "4", cuarta: "4", quinto: "5", quinta: "5",
  sexto: "6", sexta: "6", septimo: "7", séptimo: "7", septima: "7", séptima: "7", octavo: "8", octava: "8", noveno: "9", novena: "9", decimo: "10", décimo: "10",
  uno: "1", dos: "2", tres: "3", cuatro: "4", cinco: "5", seis: "6", siete: "7", ocho: "8", nueve: "9", diez: "10",
};
const WORD = Object.keys(ORD).sort((a, b) => b.length - a.length).join("|");
const VAL = `(\\d{1,2}|[a-d]|izquierda|izda|derecha|dcha|centro|${WORD})`;

const tidy = (s: string) => s.replace(/\s{2,}/g, " ").replace(/\s*,\s*(,\s*)*/g, ", ").replace(/^[\s,.;:-]+|[\s,.;:-]+$/g, "").trim();
const unit = (v: string) => {
  const w = v.toLowerCase();
  if (ORD[w]) return ORD[w];
  if (/^izq|^izda/.test(w)) return "IZ";
  if (/^der|^dcha/.test(w)) return "DR";
  if (w === "centro") return "CE";
  return v.toUpperCase();
};
/** «389.000», «389 000», «389k», «1,2 millones» → euros enteros. */
function euros(n: string, mult?: string): number {
  let v = Number(n.replace(/[.\s](?=\d{3}\b)/g, "").replace(",", "."));
  if (/^k|^mil$/i.test(mult ?? "")) v *= 1000;
  if (/^mill|^m$/i.test(mult ?? "")) v *= 1_000_000;
  return Math.round(v);
}

export function parseRequest(raw: string): ParsedRequest {
  let s = ` ${raw.replace(/\s+/g, " ").trim()} `;
  const out: ParsedRequest = { query: "" };
  const cut = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = s.match(re);
    if (m) { fn(m); s = s.replace(m[0], " , "); }
  };

  // Operación.
  cut(/\b(?:para |voy a |quiero |queremos )?(alquilar|alquiler|arrendar|de alquiler|en alquiler)\b/i, () => { out.kind = "alquiler"; });
  cut(/\b(?:para |voy a |quiero |queremos )?(comprar|compra|en venta|a la venta|de venta)\b/i, () => { out.kind = out.kind ?? "compra"; });

  // Metros: «75 m2», «75 metros», «75 m²».
  cut(/\b(\d{2,4})(?:[.,]\d+)?\s?(?:m2|m²|mts?|metros(?: cuadrados)?)\b/i, (m) => { out.advertisedM2 = m[1]; });

  // Precio con moneda o «al mes». «1.200 € al mes» implica alquiler.
  cut(/\b(\d{1,3}(?:[.\s]\d{3})+|\d+(?:[.,]\d+)?)\s?(k|mil|millones?|m)?\s?(?:€|euros?|eur)\s?(?:(?:al|\/|por)\s?mes|mensuales)?/i, (m) => {
    const v = euros(m[1], m[2]);
    if (v >= 100) out.price = String(v);
    if (/mes|mensual/i.test(m[0])) out.kind = "alquiler";
  });
  if (!out.price) cut(/\b(?:precio|pide[n]?|por|cuesta)\s(\d{1,3}(?:[.\s]\d{3})+|\d+(?:[.,]\d+)?)\s?(k|mil|millones?)?\b/i, (m) => {
    const v = euros(m[1], m[2]);
    if (v >= 100) out.price = String(v);
  });

  // Planta y puerta: «planta 3 puerta 1», «3º 1ª», «3º-1», «tercero primera», «ático 2», «bajo B».
  cut(new RegExp(`\\b(?:piso|planta)\\s${VAL}\\b`, "i"), (m) => { out.floor = unit(m[1]); });
  cut(new RegExp(`\\b(?:puerta|pta\\.?)\\s${VAL}\\b`, "i"), (m) => { out.door = unit(m[1]); });
  if (!out.floor) cut(/\b(\d{1,2})\s?[º°o]\s?[-\s]?\s?(\d{1,2}|[a-d])\s?[ªa]?(?=[\s,.;]|$)/i, (m) => { out.floor = m[1]; out.door = out.door ?? unit(m[2]); });
  if (!out.floor) cut(new RegExp(`(?:^|[\\s,])(${WORD})(?:\\s(\\d{1,2}|[a-d]|${WORD}|izquierda|derecha|centro))?(?=[\\s,.;]|$)`, "i"), (m) => {
    out.floor = unit(m[1]);
    if (m[2] && !out.door) out.door = unit(m[2]);
  });
  if (!out.floor) cut(/\b(\d{1,2})\s?[º°]/, (m) => { out.floor = m[1]; });

  out.query = tidy(s.replace(/\b(?:en la |en el |en |de la |del |quiero |un informe |informe |de |el piso |piso )(?=,|\s,)/gi, " "));
  return out;
}

/** Lo que queda no parece una dirección ni una referencia catastral: mejor que lo lea la IA. */
export function needsHelp(p: ParsedRequest): boolean {
  const q = p.query;
  if (/^[0-9A-Z]{14}([0-9A-Z]{6})?$/i.test(q.replace(/\s/g, ""))) return false;
  const words = q.split(/\s+/).filter(Boolean).length;
  return !/\d/.test(q) || words > 9;
}

/** Resumen de lo entendido para enseñarlo antes de buscar. */
export function describe(p: ParsedRequest, lang: "es" | "en" = "es"): string[] {
  const en = lang === "en";
  const nf = (n: string) => n.replace(/\B(?=(\d{3})+(?!\d))/g, en ? "," : ".");
  return [
    p.kind && (p.kind === "compra" ? (en ? "buying" : "compra") : (en ? "renting" : "alquiler")),
    p.floor && `${en ? "floor" : "planta"} ${p.floor}`,
    p.door && `${en ? "door" : "puerta"} ${p.door}`,
    p.price && `${nf(p.price)} €${p.kind === "alquiler" ? (en ? "/month" : "/mes") : ""}`,
    p.advertisedM2 && `${p.advertisedM2} m²`,
  ].filter(Boolean) as string[];
}

/*
 * Comunidades autónomas: a cuál pertenece un inmueble y qué reglas cambian en cada una (puro: tiene tests).
 * Fuente de las reglas: docs/FUENTES-POR-COMUNIDAD.md. La cédula y el derecho civil son información, no
 * asesoramiento jurídico: «revisar» significa que las fuentes discrepan y hay que confirmarlo con un profesional.
 */

export type RegionId =
  | "andalucia" | "aragon" | "asturias" | "baleares" | "canarias" | "cantabria" | "castilla_la_mancha" | "castilla_leon"
  | "cataluna" | "valenciana" | "extremadura" | "galicia" | "madrid" | "murcia" | "navarra" | "pais_vasco" | "la_rioja"
  | "ceuta" | "melilla";

export type Region = {
  name: string;
  /** Cédula de habitabilidad para vender o alquilar vivienda usada. */
  cedula: "obligatoria" | "no" | "revisar";
  /** Derecho civil propio (afecta a contratos y arras) o el Código Civil común. */
  civil: "propio" | "comun";
  /** Catastro del Estado o foral (País Vasco y Navarra: el Catastro estatal no los cubre). */
  catastro: "estatal" | "foral";
  /** Ha declarado zonas de mercado residencial tensionado (Ley 12/2023). */
  tensionadas: boolean;
  /** Sistema eléctrico peninsular (el PVPC publicado es el peninsular). */
  peninsula: boolean;
};

const R = (name: string, cedula: Region["cedula"], civil: Region["civil"], o: Partial<Pick<Region, "catastro" | "tensionadas" | "peninsula">> = {}): Region =>
  ({ name, cedula, civil, catastro: o.catastro ?? "estatal", tensionadas: o.tensionadas ?? false, peninsula: o.peninsula ?? true });

export const REGIONS: Record<RegionId, Region> = {
  andalucia: R("Andalucía", "no", "comun"),
  aragon: R("Aragón", "no", "propio"),
  asturias: R("Asturias", "obligatoria", "comun", { tensionadas: true }),
  baleares: R("Illes Balears", "obligatoria", "propio", { peninsula: false }),
  canarias: R("Canarias", "obligatoria", "comun", { peninsula: false }),
  cantabria: R("Cantabria", "revisar", "comun"),
  castilla_la_mancha: R("Castilla-La Mancha", "no", "comun"),
  castilla_leon: R("Castilla y León", "no", "comun"),
  cataluna: R("Cataluña", "obligatoria", "propio", { tensionadas: true }),
  valenciana: R("Comunitat Valenciana", "revisar", "comun"),
  extremadura: R("Extremadura", "obligatoria", "comun"),
  galicia: R("Galicia", "no", "propio", { tensionadas: true }),
  madrid: R("Comunidad de Madrid", "no", "comun"),
  murcia: R("Región de Murcia", "obligatoria", "comun"),
  navarra: R("Navarra", "obligatoria", "propio", { catastro: "foral", tensionadas: true }),
  pais_vasco: R("País Vasco", "no", "propio", { catastro: "foral", tensionadas: true }),
  la_rioja: R("La Rioja", "obligatoria", "comun"),
  ceuta: R("Ceuta", "revisar", "comun", { peninsula: false }),
  melilla: R("Melilla", "revisar", "comun", { peninsula: false }),
};

/** Código INE de provincia (los dos primeros dígitos del código postal) → comunidad. */
const BY_PROVINCE: Record<string, RegionId> = {
  "01": "pais_vasco", "02": "castilla_la_mancha", "03": "valenciana", "04": "andalucia", "05": "castilla_leon", "06": "extremadura",
  "07": "baleares", "08": "cataluna", "09": "castilla_leon", "10": "extremadura", "11": "andalucia", "12": "valenciana",
  "13": "castilla_la_mancha", "14": "andalucia", "15": "galicia", "16": "castilla_la_mancha", "17": "cataluna", "18": "andalucia",
  "19": "castilla_la_mancha", "20": "pais_vasco", "21": "andalucia", "22": "aragon", "23": "andalucia", "24": "castilla_leon",
  "25": "cataluna", "26": "la_rioja", "27": "galicia", "28": "madrid", "29": "andalucia", "30": "murcia", "31": "navarra",
  "32": "galicia", "33": "asturias", "34": "castilla_leon", "35": "canarias", "36": "galicia", "37": "castilla_leon",
  "38": "canarias", "39": "cantabria", "40": "castilla_leon", "41": "andalucia", "42": "castilla_leon", "43": "cataluna",
  "44": "aragon", "45": "castilla_la_mancha", "46": "valenciana", "47": "castilla_leon", "48": "pais_vasco", "49": "castilla_leon",
  "50": "aragon", "51": "ceuta", "52": "melilla",
};

export const PROVINCE_NAME: Record<string, string> = {
  "01": "Araba/Álava", "02": "Albacete", "03": "Alicante/Alacant", "04": "Almería", "05": "Ávila", "06": "Badajoz", "07": "Illes Balears",
  "08": "Barcelona", "09": "Burgos", "10": "Cáceres", "11": "Cádiz", "12": "Castellón/Castelló", "13": "Ciudad Real", "14": "Córdoba",
  "15": "A Coruña", "16": "Cuenca", "17": "Girona", "18": "Granada", "19": "Guadalajara", "20": "Gipuzkoa", "21": "Huelva", "22": "Huesca",
  "23": "Jaén", "24": "León", "25": "Lleida", "26": "La Rioja", "27": "Lugo", "28": "Madrid", "29": "Málaga", "30": "Murcia", "31": "Navarra",
  "32": "Ourense", "33": "Asturias", "34": "Palencia", "35": "Las Palmas", "36": "Pontevedra", "37": "Salamanca", "38": "Santa Cruz de Tenerife",
  "39": "Cantabria", "40": "Segovia", "41": "Sevilla", "42": "Soria", "43": "Tarragona", "44": "Teruel", "45": "Toledo", "46": "Valencia/València",
  "47": "Valladolid", "48": "Bizkaia", "49": "Zamora", "50": "Zaragoza", "51": "Ceuta", "52": "Melilla",
};

/** «8», «08» o «08012» → «08» (si es una provincia válida). */
export function provinceCode(v: string | number | null | undefined): string | null {
  const digits = String(v ?? "").trim().match(/^\d{1,5}$/)?.[0];
  if (!digits) return null;
  const code = digits.length === 5 ? digits.slice(0, 2) : digits.padStart(2, "0");
  return BY_PROVINCE[code] ? code : null;
}

export const regionOf = (province: string | number | null | undefined): RegionId | null => {
  const c = provinceCode(province);
  return c ? BY_PROVINCE[c] : null;
};

/** Código postal de un texto («… 48001 Bilbao …»). */
export function postcodeIn(text: string | null | undefined): string | null {
  const m = /\b(0[1-9]|[1-4]\d|5[0-2])\d{3}\b/.exec(text ?? "");
  return m ? m[0] : null;
}

/** Municipio y provincia de la descripción del Catastro: «CL VERDI 34 08012 BARCELONA (BARCELONA)». */
export function placeFromCatastro(ldt: string | null | undefined): { municipality: string | null; province: string | null } {
  const m = /([A-ZÀ-Ü'·.\- /]+?)\s*\(([A-ZÀ-Ü'·.\- /]+)\)\s*$/i.exec((ldt ?? "").trim());
  if (!m) return { municipality: null, province: null };
  const tidy = (s: string) => s.trim().toLowerCase().replace(/(^|[\s/'(-])(\p{L})/gu, (_, a: string, b: string) => a + b.toUpperCase())
    .replace(/ (De|Del|La|Las|Los|Les|El|I|Y|D') /g, (w) => w.toLowerCase());
  return { municipality: tidy(m[1].replace(/^.*\b\d{5}\s+/, "")), province: tidy(m[2]) };
}

export const isBarcelonaCity = (municipality: string | null | undefined) => /^barcelona$/i.test((municipality ?? "").trim());

/** Dónde está el inmueble y qué fuentes aplican: las de Cataluña y las de la ciudad de Barcelona. */
export type Place = { region: RegionId | null; name: string; cat: boolean; bcn: boolean };

/** Caja de la ciudad de Barcelona: red de seguridad si el Catastro no devuelve la provincia. */
const inBarcelonaBox = (lat: number, lon: number) => lat > 41.32 && lat < 41.47 && lon > 2.05 && lon < 2.23;

export function placeOf(p: { region: RegionId | null; municipality: string | null; lat: number; lon: number }): Place {
  const region = p.region ?? (inBarcelonaBox(p.lat, p.lon) ? "cataluna" : null);
  const cat = region === "cataluna";
  const bcn = cat && (p.municipality ? isBarcelonaCity(p.municipality) : inBarcelonaBox(p.lat, p.lon));
  return { region, name: region ? REGIONS[region].name : "esta comunidad", cat, bcn };
}

/** Comunidad de un informe ya guardado. Los anteriores a esta versión son todos de Barcelona. */
export const regionOfSections = (s: { zona?: { region?: RegionId | null } } | null | undefined): RegionId | null =>
  s?.zona ? (s.zona.region === undefined ? "cataluna" : s.zona.region ?? null) : null;

import "server-only";
import { cached, fetchText } from "./http";

/**
 * Consultas GetFeatureInfo en un punto. Capas y formatos verificados contra los servicios reales (nov. 2026).
 */
export async function wmsFeatureInfo(opts: {
  source: string;
  url: string;
  layers: string;
  lat: number;
  lon: number;
  infoFormat?: string;
  radiusDeg?: number;
}): Promise<string> {
  const d = opts.radiusDeg ?? 0.0003; // ~30 m
  const params = new URLSearchParams({
    SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetFeatureInfo",
    LAYERS: opts.layers, QUERY_LAYERS: opts.layers, STYLES: "",
    CRS: "EPSG:4326", BBOX: `${opts.lat - d},${opts.lon - d},${opts.lat + d},${opts.lon + d}`, // 1.3.0 + 4326 = lat,lon
    WIDTH: "101", HEIGHT: "101", I: "50", J: "50",
    INFO_FORMAT: opts.infoFormat ?? "text/plain", FEATURE_COUNT: "10",
  });
  const text = await fetchText(opts.source, `${opts.url}${opts.url.includes("?") ? "&" : "?"}${params}`, { timeoutMs: 10_000 });
  if (/ServiceException|unacceptable layer/i.test(text)) throw new Error(`[${opts.source}] ${text.slice(0, 200)}`);
  return text;
}

export const WMS = {
  snczi: { url: "https://servicios.idee.es/wms-inspire/riesgos-naturales/inundaciones", layers: { T10: "NZ.Flood.FluvialT10", T100: "NZ.Flood.FluvialT100", T500: "NZ.Flood.FluvialT500", M100: "NZ.Flood.MarinaT100", M500: "NZ.Flood.MarinaT500" } },
  ambQualificacio: { url: "https://geoportal.amb.cat/geoserveis/services/qualificacio_refos/MapServer/WMSServer", layers: "QU_Trames" },
  ambExpedients: { url: "https://geoportal.amb.cat/geoserveis/services/expedients_refos/MapServer/WMSServer", layers: "Expedients_Linies" },
  ambSectors: { url: "https://geoportal.amb.cat/geoserveis/services/sectors_refos/MapServer/WMSServer", layers: "SECT_Trames" },
  ambPatrimoni: { url: "https://geoportal.amb.cat/geoserveis/services/cataleg_patrimoni_refos/MapServer/WMSServer", layers: "Catàleg_Trames" },
  bcnQualificacions: { url: "https://w133.bcn.cat/WMSQUALIFICACIONS/service.svc/get", layers: "Polígon_de_qualificació_urbanística" },
  icgcRiscos: { url: "https://geoserveis.icgc.cat/servei/catalunya/riscos-geologics/wms", layers: "G6MP_PA" },
  icgcOrto: { url: "https://geoserveis.icgc.cat/servei/catalunya/orto-territorial/wms" },
} as const;

// ---------- Parsers (puros, con tests) ----------

/**
 * Servicios ráster de GeoServer (SNCZI): «GRAY_INDEX = …». Valores sin dato verificados el 3/11/2026 en
 * el Eixample, el cauce del Besòs y el del Llobregat: 999 (T10, T100), -3.4E38 (T500) y -9999 (marina).
 */
export function parseGrayIndex(text: string): number | null {
  const m = text.match(/GRAY_INDEX\s*[=:]\s*(-?[\d.]+(?:E[-+]?\d+)?)/i);
  if (!m) return null;
  const v = Number(m[1]);
  if (!Number.isFinite(v) || v < -1e30 || v === 999 || v === -9999) return null;
  return v;
}

/** ArcGIS (AMB): <FIELDS A="…" B="…"></FIELDS> por cada elemento. */
export function parseEsriFields(xml: string): Record<string, string>[] {
  return [...xml.matchAll(/<FIELDS\s([^>]*)>/g)].map((m) => {
    const o: Record<string, string> = {};
    for (const a of m[1].matchAll(/([A-Za-z_][\w.]*)="([^"]*)"/g)) o[a[1]] = a[2].replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&apos;/g, "'");
    return o;
  });
}

/** GeoMedia (Ajuntament de Barcelona): tablas featureTh/featureTd; un elemento nuevo empieza en «ID». */
export function parseGeomediaHtml(html: string): Record<string, string>[] {
  const cells = [...html.matchAll(/<TD class="featureTh">\s*([^<]*?)\s*<\/TD>\s*<TD>\s*<\/TD>\s*<TD class="featureTd">\s*([^<]*?)\s*<\/TD>/gi)];
  const out: Record<string, string>[] = [];
  for (const [, k, v] of cells) {
    if (k === "ID" || !out.length) out.push({});
    out[out.length - 1][k] = v.replace(/&nbsp;/g, " ").trim();
  }
  return out;
}

/** ICGC (MapServer, text/plain): «@CAPA OBJECTID;Shape;TXT;Codi tipus;Descripcio;… 30853;Polygon; ;NO_OBS;Perillositat no observada;…» */
export function parseIcgcRisk(text: string): { code: string; description: string } | null {
  const m = text.match(/Polygon;[^;]*;\s*([^;]*?)\s*;\s*([^;]*?)\s*;/);
  if (!m) return null;
  return { code: m[1], description: m[2] };
}

// ---------- Consultas de alto nivel ----------

/** `covered` es falso si ninguna capa tiene dato en el punto: la cartografía estatal no lo cubre. */
export type FloodResult = { covered: boolean; fluvialT10: boolean; fluvialT100: boolean; fluvialT500: boolean; marineT100: boolean; marineT500: boolean };

export async function floodAt(lat: number, lon: number): Promise<FloodResult> {
  return cached("snczi-v2", `${lat.toFixed(5)},${lon.toFixed(5)}`, 24 * 90, async () => {
    const L = WMS.snczi.layers;
    const q = async (layer: string) => parseGrayIndex(await wmsFeatureInfo({ source: "snczi", url: WMS.snczi.url, layers: layer, lat, lon, radiusDeg: 0.0001 }));
    const v = await Promise.all([q(L.T10), q(L.T100), q(L.T500), q(L.M100), q(L.M500)]);
    const inside = (x: number | null) => x != null && x > 0;
    return { covered: v.some((x) => x != null), fluvialT10: inside(v[0]), fluvialT100: inside(v[1]), fluvialT500: inside(v[2]), marineT100: inside(v[3]), marineT500: inside(v[4]) };
  });
}

export type Zoning = { code: string; description: string; system: boolean };

/** Calificación urbanística (refundido metropolitano, AMB). Ignora el viario que rodea la parcela. */
export async function zoningAt(lat: number, lon: number): Promise<Zoning[]> {
  return cached("amb-qualificacio", `${lat.toFixed(5)},${lon.toFixed(5)}`, 24 * 30, async () => {
    const xml = await wmsFeatureInfo({ source: "amb-qualificacio", ...WMS.ambQualificacio, lat, lon, infoFormat: "text/xml", radiusDeg: 0.0001 });
    return parseEsriFields(xml).map((f) => ({ code: f.CLAU_URB, description: f.DESCRIP, system: /^S/.test(f.SINTETIC ?? "") })).filter((z) => z.code);
  });
}

export type PlanExpedient = { code: string; name: string; approved: string | null; published: string | null; url: string | null };

/** Expedientes de planeamiento vigentes que afectan al punto (AMB, con enlace a la ficha municipal). */
export async function plansAt(lat: number, lon: number): Promise<PlanExpedient[]> {
  return cached("amb-expedients", `${lat.toFixed(5)},${lon.toFixed(5)}`, 24 * 7, async () => {
    const xml = await wmsFeatureInfo({ source: "amb-expedients", ...WMS.ambExpedients, lat, lon, infoFormat: "text/xml", radiusDeg: 0.0001 });
    const clean = (d?: string) => (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !d.startsWith("9999") ? d : null);
    return parseEsriFields(xml)
      .filter((f) => f.VIGENT !== "N")
      .map((f) => ({ code: f.CMB, name: f.NOMEXP, approved: clean(f.DAPRDEF), published: clean(f.DPUBLIC), url: f.URL || null }))
      .sort((a, b) => String(b.approved ?? "").localeCompare(String(a.approved ?? "")));
  });
}

/** Sectores de planeamiento pendientes de desarrollo (AMB). */
export async function sectorsAt(lat: number, lon: number): Promise<Record<string, string>[]> {
  const xml = await wmsFeatureInfo({ source: "amb-sectors", ...WMS.ambSectors, lat, lon, infoFormat: "text/xml", radiusDeg: 0.0001 });
  return parseEsriFields(xml);
}

/** Catálogo de patrimonio (refundido AMB). */
export async function heritageAt(lat: number, lon: number): Promise<Record<string, string>[]> {
  const xml = await wmsFeatureInfo({ source: "amb-patrimoni", ...WMS.ambPatrimoni, lat, lon, infoFormat: "text/xml", radiusDeg: 0.0001 });
  return parseEsriFields(xml);
}

/** Calificación municipal detallada (Ajuntament): alturas, usos y afectaciones. */
export async function bcnZoningAt(lat: number, lon: number): Promise<Record<string, string>[]> {
  const html = await wmsFeatureInfo({ source: "bcn-qualificacions", ...WMS.bcnQualificacions, lat, lon, infoFormat: "text/html", radiusDeg: 0.0001 });
  return parseGeomediaHtml(html);
}

export async function geoRiskAt(lat: number, lon: number) {
  const text = await wmsFeatureInfo({ source: "icgc-riscos", ...WMS.icgcRiscos, lat, lon });
  return parseIcgcRisk(text);
}

/** Ortofotos del ICGC para ver cómo ha cambiado la manzana (imágenes servidas por el propio ICGC). */
export const ORTO_YEARS = [
  { year: "1945", layer: "ortofoto_1m_blanc_i_negre_1945" },
  { year: "1956", layer: "ortofoto_50cm_blanc_i_negre_1956" },
  { year: "1977", layer: "ortofoto_25cm_blanc_i_negre_1977" },
  { year: "1986", layer: "ortofoto_50cm_blanc_i_negre_1986" },
  { year: "2005", layer: "ortofoto_50cm_color_2005" },
  { year: "Actual", layer: "ortofoto_color_vigent" },
];

export function orthoUrl(layer: string, lat: number, lon: number, halfDeg = 0.0012) {
  // Imagen 4:3 sin deformar: a 41° N un grado de longitud mide ~0,75 de uno de latitud.
  const halfLat = halfDeg * 0.75 * 0.75;
  const q = new URLSearchParams({
    SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetMap", LAYERS: layer, STYLES: "",
    CRS: "EPSG:4326", BBOX: `${lat - halfLat},${lon - halfDeg},${lat + halfLat},${lon + halfDeg}`,
    WIDTH: "480", HEIGHT: "360", FORMAT: "image/jpeg",
  });
  return `${WMS.icgcOrto.url}?${q}`;
}

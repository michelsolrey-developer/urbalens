import "server-only";
import { fetchText } from "./http";

/**
 * Consulta GetFeatureInfo de un WMS en un punto. Devuelve el texto de respuesta
 * (cada servicio responde distinto) o null si no hay información.
 */
export async function wmsFeatureInfo(opts: {
  source: string;
  url: string;
  layers: string;
  lat: number;
  lon: number;
  infoFormat?: string;
}): Promise<string | null> {
  const d = 0.0005; // ~50 m alrededor del punto
  const bbox = `${opts.lat - d},${opts.lon - d},${opts.lat + d},${opts.lon + d}`; // WMS 1.3.0 + EPSG:4326 = lat,lon
  const params = new URLSearchParams({
    SERVICE: "WMS", VERSION: "1.3.0", REQUEST: "GetFeatureInfo",
    LAYERS: opts.layers, QUERY_LAYERS: opts.layers, STYLES: "",
    CRS: "EPSG:4326", BBOX: bbox, WIDTH: "101", HEIGHT: "101", I: "50", J: "50",
    INFO_FORMAT: opts.infoFormat ?? "text/plain", FEATURE_COUNT: "5",
  });
  const text = await fetchText(opts.source, `${opts.url}${opts.url.includes("?") ? "&" : "?"}${params}`, { timeoutMs: 10_000 });
  const clean = text.trim();
  if (!clean || /no features|no se han encontrado|ServiceException/i.test(clean)) return null;
  return clean;
}

/**
 * Servicios usados en el informe. Los nombres de capa deben confirmarse con
 * GetCapabilities antes de producción (ver docs/fuentes.md).
 */
export const WMS = {
  inundacionEstatal: { url: "https://servicios.idee.es/wms-inspire/riesgos-naturales/inundaciones", layers: "NZ.RiskZone" },
  patrimonioAmb: { url: "https://geoportal.amb.cat/geoserveis/services/cataleg_patrimoni_refos/MapServer/WMSServer", layers: "0" },
  qualificacionsBcn: { url: "https://w133.bcn.cat/WMSQUALIFICACIONS/service.svc/get", layers: "0" },
};

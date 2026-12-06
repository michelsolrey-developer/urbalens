/**
 * Imágenes oficiales del inmueble: fachada (Catastro), vista aérea (PNOA, IGN), parcela sobre la vista aérea
 * (cartografía del Catastro) y vistas aéreas antiguas (ICGC en Cataluña, IGN en el resto).
 * Solo construye las direcciones de los servicios WMS públicos; las sirve /api/informe/[id]/imagen con caché.
 */
import type { RegionId } from "@/lib/region";

export type MediaKind = "fachada" | "aerea" | "parcela" | `h-${string}`;
export type MediaItem = { kind: MediaKind; label: [string, string]; source: string; year?: string };

/** Recuadro 4:3 alrededor del punto (a 40° N un grado de longitud mide ~0,76 de uno de latitud). */
export function bbox(lat: number, lon: number, halfLon = 0.0011) {
  const halfLat = halfLon * 0.76 * 0.75;
  return { minLat: lat - halfLat, minLon: lon - halfLon, maxLat: lat + halfLat, maxLon: lon + halfLon };
}

const wms = (base: string, p: Record<string, string>) => `${base}?${new URLSearchParams({ SERVICE: "WMS", REQUEST: "GetMap", STYLES: "", WIDTH: "960", HEIGHT: "720", ...p })}`;

export const ICGC_YEARS = [
  { year: "1956", layer: "ortofoto_50cm_blanc_i_negre_1956" },
  { year: "1986", layer: "ortofoto_50cm_blanc_i_negre_1986" },
  { year: "2005", layer: "ortofoto_50cm_color_2005" },
];
export const IGN_YEARS = [
  { year: "1956", layer: "AMS_1956-1957" },
  { year: "1984", layer: "Nacional_1981-1986" },
  { year: "2004", layer: "PNOA2004" },
];

/** Qué imágenes ofrece el informe para esta ubicación. */
export function mediaFor(region: RegionId | null | undefined): MediaItem[] {
  const hist = region === "cataluna" ? ICGC_YEARS : IGN_YEARS;
  const src = region === "cataluna" ? "Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0)" : "PNOA histórico © Instituto Geográfico Nacional (CC BY 4.0)";
  return [
    { kind: "fachada", label: ["Fachada", "Façade"], source: "Dirección General del Catastro" },
    { kind: "parcela", label: ["Parcela vista desde el aire", "Plot from the air"], source: "PNOA © IGN · cartografía de la Dirección General del Catastro" },
    ...hist.map((h) => ({ kind: `h-${h.year}` as MediaKind, year: h.year, label: [`La zona en ${h.year}`, `The area in ${h.year}`] as [string, string], source: src })),
  ];
}

/** Dirección del servicio público para cada imagen. `layer: "fondo" | "lineas"` separa la vista aérea de las lindes. */
export function mediaUrl(kind: MediaKind, o: { lat: number; lon: number; parcelRef?: string | null; region?: RegionId | null }, layer: "fondo" | "lineas" = "fondo"): string | null {
  const b = bbox(o.lat, o.lon);
  // WMS 1.3.0 con EPSG:4326: el orden de ejes es latitud, longitud. En 1.1.1, longitud, latitud.
  const box13 = `${b.minLat},${b.minLon},${b.maxLat},${b.maxLon}`, box11 = `${b.minLon},${b.minLat},${b.maxLon},${b.maxLat}`;
  if (kind === "fachada") return o.parcelRef && /^[0-9A-Z]{14}$/.test(o.parcelRef) ? `https://ovc.catastro.meh.es/OVCServWeb/OVCWcfLibres/OVCFotoFachada.svc/RecuperarFotoFachadaGet?ReferenciaCatastral=${o.parcelRef}` : null;
  if (kind === "aerea" || (kind === "parcela" && layer === "fondo")) return wms("https://www.ign.es/wms-inspire/pnoa-ma", { VERSION: "1.3.0", LAYERS: "OI.OrthoimageCoverage", CRS: "EPSG:4326", BBOX: box13, FORMAT: "image/jpeg" });
  if (kind === "parcela") return wms("https://ovc.catastro.meh.es/Cartografia/WMS/ServidorWMS.aspx", { VERSION: "1.1.1", LAYERS: "Catastro", SRS: "EPSG:4326", BBOX: box11, FORMAT: "image/png", TRANSPARENT: "TRUE" });
  const year = kind.slice(2);
  if (o.region === "cataluna") {
    const l = ICGC_YEARS.find((y) => y.year === year);
    return l ? wms("https://geoserveis.icgc.cat/servei/catalunya/orto-territorial/wms", { VERSION: "1.3.0", LAYERS: l.layer, CRS: "EPSG:4326", BBOX: box13, FORMAT: "image/jpeg" }) : null;
  }
  const l = IGN_YEARS.find((y) => y.year === year);
  return l ? wms("https://www.ign.es/wms/pnoa-historico", { VERSION: "1.3.0", LAYERS: l.layer, CRS: "EPSG:4326", BBOX: box13, FORMAT: "image/jpeg" }) : null;
}

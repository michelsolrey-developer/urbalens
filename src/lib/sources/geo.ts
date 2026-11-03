/**
 * Utilidades geométricas sin dependencias: lectura de WKB (GeoPackage) y escritura de WKT/EWKT,
 * con transformación de coordenadas (Open Data BCN publica en ETRS89 UTM 31N, EPSG:25831).
 */
import { utm31ToWgs84 } from "./utm";

export type Coord = [number, number];
export type Geom =
  | { type: "Point"; coords: Coord }
  | { type: "LineString"; coords: Coord[] }
  | { type: "Polygon"; coords: Coord[][] }
  | { type: "MultiPoint"; coords: Coord[] }
  | { type: "MultiLineString"; coords: Coord[][] }
  | { type: "MultiPolygon"; coords: Coord[][][] };

/** Lee una geometría WKB (ISO o extendida; ignora Z y M). */
export function parseWkb(buf: Uint8Array, start = 0): { geom: Geom; end: number } {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let o = start;
  const read = (): Geom => {
    const le = dv.getUint8(o) === 1; o += 1;
    let t = dv.getUint32(o, le); o += 4;
    // EWKB: flags en los bits altos; ISO: +1000 (Z), +2000 (M), +3000 (ZM)
    const hasZ = (t & 0x80000000) !== 0 || (t % 10000 >= 1000 && t % 10000 < 2000) || t % 10000 >= 3000;
    const hasM = (t & 0x40000000) !== 0 || (t % 10000 >= 2000);
    if (t & 0x20000000) o += 4; // SRID embebido
    t = (t & 0x0fffffff) % 1000;
    const dims = 2 + (hasZ ? 1 : 0) + (hasM ? 1 : 0);
    const pt = (): Coord => { const x = dv.getFloat64(o, le), y = dv.getFloat64(o + 8, le); o += 8 * dims; return [x, y]; };
    const n = () => { const v = dv.getUint32(o, le); o += 4; return v; };
    const ring = () => Array.from({ length: n() }, pt);
    switch (t) {
      case 1: return { type: "Point", coords: pt() };
      case 2: return { type: "LineString", coords: ring() };
      case 3: return { type: "Polygon", coords: Array.from({ length: n() }, ring) };
      case 4: return { type: "MultiPoint", coords: Array.from({ length: n() }, () => (read() as { coords: Coord }).coords) };
      case 5: return { type: "MultiLineString", coords: Array.from({ length: n() }, () => (read() as { coords: Coord[] }).coords) };
      case 6: return { type: "MultiPolygon", coords: Array.from({ length: n() }, () => (read() as { coords: Coord[][] }).coords) };
      default: throw new Error(`Tipo WKB no soportado: ${t}`);
    }
  };
  const geom = read();
  return { geom, end: o };
}

/** Geometría de una fila GeoPackage: cabecera «GP» + sobre opcional + WKB. */
export function parseGpkgGeometry(blob: Uint8Array): Geom | null {
  if (!blob || blob.length < 8 || blob[0] !== 0x47 || blob[1] !== 0x50) return null;
  const flags = blob[3];
  if (flags & 0x10) return null; // geometría vacía
  const envelope = [0, 32, 48, 48, 64][(flags >> 1) & 0x07] ?? 0;
  return parseWkb(blob, 8 + envelope).geom;
}

export type Transform = (c: Coord) => Coord;
export const utmToLonLat: Transform = ([x, y]) => { const { lat, lon } = utm31ToWgs84(x, y); return [lon, lat]; };
export const identity: Transform = (c) => c;

const fmt = (c: Coord) => `${+c[0].toFixed(7)} ${+c[1].toFixed(7)}`;
const ringWkt = (r: Coord[], t: Transform) => `(${r.map((c) => fmt(t(c))).join(",")})`;

export function toWkt(g: Geom, t: Transform = identity): string {
  switch (g.type) {
    case "Point": return `POINT(${fmt(t(g.coords))})`;
    case "LineString": return `LINESTRING${ringWkt(g.coords, t)}`;
    case "Polygon": return `POLYGON(${g.coords.map((r) => ringWkt(r, t)).join(",")})`;
    case "MultiPoint": return `MULTIPOINT(${g.coords.map((c) => `(${fmt(t(c))})`).join(",")})`;
    case "MultiLineString": return `MULTILINESTRING(${g.coords.map((r) => ringWkt(r, t)).join(",")})`;
    case "MultiPolygon": return `MULTIPOLYGON(${g.coords.map((p) => `(${p.map((r) => ringWkt(r, t)).join(",")})`).join(",")})`;
  }
}

/** Polígonos siempre como MultiPolygon (la columna de zonas lo exige). */
export function toMultiPolygonWkt(g: Geom, t: Transform = identity): string | null {
  if (g.type === "Polygon") return toWkt({ type: "MultiPolygon", coords: [g.coords] }, t);
  if (g.type === "MultiPolygon") return toWkt(g, t);
  return null;
}

/** Detecta si las coordenadas están en UTM (metros) o ya en grados. */
export function guessTransform(g: Geom): Transform {
  const first = (function f(x: unknown): Coord { return Array.isArray(x) && typeof x[0] === "number" ? (x as Coord) : f((x as unknown[])[0]); })(g.coords);
  return Math.abs(first[0]) > 1000 ? utmToLonLat : identity;
}

/** Centroide aproximado (media de vértices) en las coordenadas originales. */
export function roughCentroid(g: Geom): Coord {
  const pts: Coord[] = [];
  (function walk(x: unknown) { if (Array.isArray(x) && typeof x[0] === "number") pts.push(x as Coord); else if (Array.isArray(x)) x.forEach(walk); })(g.coords);
  return [pts.reduce((a, p) => a + p[0], 0) / pts.length, pts.reduce((a, p) => a + p[1], 0) / pts.length];
}

/** Lee WKT simple (POINT, LINESTRING, POLYGON, MULTI*) para los CSV que traen la geometría como texto. */
export function parseWkt(wkt: string): Geom | null {
  const m = wkt.trim().match(/^(MULTIPOLYGON|POLYGON|MULTILINESTRING|LINESTRING|MULTIPOINT|POINT)\s*(?:Z|M|ZM)?\s*(\(.*\))$/i);
  if (!m) return null;
  const type = m[1].toUpperCase();
  const parse = (s: string): unknown => {
    const json = s.replace(/\(/g, "[").replace(/\)/g, "]").replace(/(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)\s+(-?\d+(?:\.\d+)?(?:e[-+]?\d+)?)(?:\s+-?\d+(?:\.\d+)?)*/gi, "[$1,$2]");
    return JSON.parse(json);
  };
  const body = parse(m[2]) as unknown[];
  const map: Record<string, Geom["type"]> = { POINT: "Point", LINESTRING: "LineString", POLYGON: "Polygon", MULTIPOINT: "MultiPoint", MULTILINESTRING: "MultiLineString", MULTIPOLYGON: "MultiPolygon" };
  const gtype = map[type];
  const coords = gtype === "Point" ? (body[0] as Coord) : body;
  return { type: gtype, coords } as Geom;
}

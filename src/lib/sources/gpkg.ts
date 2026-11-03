import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import initSqlJs from "sql.js";
import { parseGpkgGeometry, type Geom } from "./geo";

/** Lee un GeoPackage (SQLite) en memoria y devuelve sus filas con la geometría ya decodificada. */
export async function readGpkg(bytes: Uint8Array, opts: { table?: string; limit?: number } = {}) {
  // En Vercel el .wasm se incluye con outputFileTracingIncludes bajo node_modules (relativo a cwd).
  // La ruta se construye en tiempo de ejecución para que el empaquetador no intente procesarlo.
  const file = ["sql-wasm", "wasm"].join(".");
  const candidates = [path.join(process.cwd(), "node_modules", "sql.js", "dist", file)];
  try {
    const resolved = createRequire(import.meta.url).resolve("sql.js");
    if (typeof resolved === "string") candidates.push(path.join(path.dirname(resolved), file));
  } catch { /* en el bundle resolve puede no estar disponible */ }
  const found = candidates.find((c) => fs.existsSync(c));
  if (!found) throw new Error(`No se encuentra ${file} (${candidates.join(", ")})`);
  const wasmBinary = fs.readFileSync(found);
  const SQL = await initSqlJs({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) as ArrayBuffer });
  const db = new SQL.Database(bytes);
  try {
    const layers = db.exec("select c.table_name, g.column_name, c.srs_id from gpkg_contents c join gpkg_geometry_columns g on g.table_name = c.table_name where c.data_type = 'features'");
    const rows = layers[0]?.values ?? [];
    if (!rows.length) throw new Error("GeoPackage sin capas de elementos");
    const [table, geomCol, srs] = (opts.table ? rows.find((r) => r[0] === opts.table) : rows[0]) ?? rows[0];
    const stmt = db.prepare(`select * from "${table}"${opts.limit ? ` limit ${opts.limit}` : ""}`);
    const out: { props: Record<string, unknown>; geom: Geom | null }[] = [];
    while (stmt.step()) {
      const r = stmt.getAsObject() as Record<string, unknown>;
      const blob = r[geomCol as string] as Uint8Array | null;
      delete r[geomCol as string];
      out.push({ props: r, geom: blob ? parseGpkgGeometry(blob) : null });
    }
    stmt.free();
    return { table: String(table), srs: Number(srs), rows: out };
  } finally {
    db.close();
  }
}

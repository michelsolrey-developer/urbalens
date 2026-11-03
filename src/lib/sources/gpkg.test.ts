import { describe, expect, it } from "vitest";
import initSqlJs from "sql.js";
import { readGpkg } from "./gpkg";

describe("GeoPackage", () => {
  it("lee capas, columnas y geometrías", async () => {
    const SQL = await initSqlJs();
    const db = new SQL.Database();
    db.run(`create table gpkg_contents (table_name text, data_type text, srs_id int);
            create table gpkg_geometry_columns (table_name text, column_name text, geometry_type_name text, srs_id int);
            insert into gpkg_contents values ('tramer', 'features', 25831);
            insert into gpkg_geometry_columns values ('tramer', 'geom', 'POINT', 25831);
            create table tramer (fid integer primary key, LDEN real, geom blob);`);
    const wkb = new Uint8Array(21); const dv = new DataView(wkb.buffer);
    dv.setUint8(0, 1); dv.setUint32(1, 1, true); dv.setFloat64(5, 430670, true); dv.setFloat64(13, 4582350, true);
    const blob = new Uint8Array([0x47, 0x50, 0, 0x01, 0x6b, 0x64, 0, 0, ...wkb]);
    db.run("insert into tramer (LDEN, geom) values (?, ?)", [67.5, blob]);
    const bytes = db.export();
    db.close();
    const out = await readGpkg(bytes);
    expect(out.table).toBe("tramer");
    expect(out.srs).toBe(25831);
    expect(out.rows[0].props).toMatchObject({ fid: 1, LDEN: 67.5 });
    expect(out.rows[0].geom).toEqual({ type: "Point", coords: [430670, 4582350] });
  });
});

/** Lector del Excel del valor tasado (tabla 4 del boletín del Ministerio). Aparte para no cargar el lector en el informe. */
import * as XLSX from "xlsx";
import { provinceFromName, norm, type ValorTasadoRow } from "./valor-tasado";

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
/** «T2A2026» → «2026-T2». */
export function periodOf(sheet: string): string | null {
  const m = /^T([1-4])A(\d{4})/.exec(sheet.trim());
  return m ? `${m[2]}-T${m[1]}` : null;
}

/** Lee las últimas `quarters` pestañas del libro. Devuelve filas y las provincias que no se han reconocido. */
export function parseValorTasado(buf: ArrayBuffer | Uint8Array, quarters = 5): { rows: ValorTasadoRow[]; unknownProvinces: string[] } {
  const wb = XLSX.read(buf, { type: "array" });
  const sheets = wb.SheetNames.filter((n) => periodOf(n)).sort((a, b) => periodOf(a)!.localeCompare(periodOf(b)!)).slice(-quarters);
  const rows: ValorTasadoRow[] = [];
  const unknown = new Set<string>();
  for (const name of sheets) {
    const period = periodOf(name)!;
    const grid = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, defval: null });
    // Las columnas: provincia, municipio, valor hasta 5 años, más de 5 años, total, (hueco), nº de tasaciones…
    const head = grid.findIndex((r) => r.some((c) => typeof c === "string" && /^municipio$/i.test(c.trim())));
    if (head < 0) continue;
    const ci = grid[head].findIndex((c) => typeof c === "string" && /^municipio$/i.test(c.trim()));
    let prov: string | null = null, provName = "";
    for (const r of grid.slice(head + 1)) {
      const p = r[ci - 1], m = r[ci];
      if (typeof p === "string" && /^\s*(n\.r|\(|fuente|nota)/i.test(p)) break; // notas al pie
      if (typeof p === "string" && p.trim()) { provName = p.trim(); prov = provinceFromName(provName); if (!prov) unknown.add(provName); }
      if (typeof m !== "string" || !m.trim() || !prov) continue;
      const total = num(r[ci + 3]);
      if (total == null) continue;
      rows.push({
        province_code: prov, municipality: m.trim(), mkey: norm(m), period,
        eur_m2_new: num(r[ci + 1]), eur_m2_old: num(r[ci + 2]), eur_m2: total, appraisals: num(r[ci + 7]),
      });
    }
  }
  return { rows, unknownProvinces: [...unknown] };
}

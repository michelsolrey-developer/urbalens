import { describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { matchMunicipality, norm, provinceFromName, valorTasadoMetric } from "./valor-tasado";
import { parseValorTasado } from "./valor-tasado-xls";

/** Libro con la forma del del Ministerio: cabecera con «Municipio», provincia solo en la primera fila del grupo. */
function book() {
  const wb = XLSX.utils.book_new();
  const sheet = (rows: unknown[][]) => XLSX.utils.aoa_to_sheet([[null, "Tabla 4."], [], [null, "Provincia", "Municipio", "Valor tasado de vivienda"], [null, null, null, "Hasta cinco años", "Con más de cinco años", "Total", null, "Hasta cinco años", "Con más de cinco años", "Total"], ...rows, [null, "n.r: el dato no es representativo"]]);
  XLSX.utils.book_append_sheet(wb, sheet([[null, "Barcelona", "Barcelona", 4914.5, 4296.4, 4305.7, null, 449, 4910, 5359], [null, null, "Hospitalet de Llobregat (L')", 3135.2, 2762.3, 2773.4, null, 146, 997, 1143]]), "T2A2025 ");
  XLSX.utils.book_append_sheet(wb, sheet([[null, "Barcelona", "Barcelona", 5109.8, 4594.6, 4601.8, null, 334, 5185, 5519], [null, null, "Hospitalet de Llobregat (L')", "n.r", 3083.4, 3094.1, null, 45, 1069, 1114], [null, "Santa Cruz de", "Adeje", 1, 2, 3000, null, 1, 2, 3], [null, "Tenerife", "Arona", 1, 2, 2900, null, 1, 2, 3], [null, "ILLES BALEARS", "Palma de Mallorca", 4410.9, 3791.6, 3814.5, null, 79, 1195, 1274]]), "T2A2026");
  return XLSX.write(wb, { type: "array", bookType: "xls" }) as ArrayBuffer;
}

describe("valor tasado del Ministerio", () => {
  it("lee el Excel: trimestres, provincias partidas en dos filas y «n.r»", () => {
    const { rows, unknownProvinces } = parseValorTasado(book());
    expect(unknownProvinces).toEqual([]);
    expect(rows).toHaveLength(7);
    expect(rows.find((r) => r.period === "2026-T2" && r.mkey === "hospitaletdellobregat")).toMatchObject({ province_code: "08", eur_m2: 3094.1, eur_m2_new: null, appraisals: 1114 });
    expect(rows.filter((r) => r.province_code === "38").map((r) => r.municipality)).toEqual(["Adeje", "Arona"]);
    expect(rows.find((r) => r.municipality === "Palma de Mallorca")?.province_code).toBe("07");
  });
  it("encuentra el municipio con el nombre del Catastro", () => {
    const c = [{ municipality: "Hospitalet de Llobregat (L')" }, { municipality: "Palma de Mallorca" }, { municipality: "Coruña (A)" }, { municipality: "Vitoria" }, { municipality: "Palmas de Gran Canaria (Las)" }];
    expect(matchMunicipality("L'Hospitalet de Llobregat", c)).toHaveLength(1);
    expect(matchMunicipality("Palma", c)[0].municipality).toBe("Palma de Mallorca");
    expect(matchMunicipality("A Coruña", c)[0].municipality).toBe("Coruña (A)");
    expect(matchMunicipality("Vitoria-Gasteiz", c)[0].municipality).toBe("Vitoria");
    expect(matchMunicipality("Las Palmas de Gran Canaria", c)[0].municipality).toBe("Palmas de Gran Canaria (Las)");
    expect(matchMunicipality("Sabadell", c)).toEqual([]);
    expect(norm("Ávila")).toBe("avila");
    expect(provinceFromName("La Coruña")).toBe("15");
  });
  it("cifra del informe con variación interanual y aviso de que no es precio de venta", () => {
    const { rows } = parseValorTasado(book());
    const m = valorTasadoMetric(rows, "L'Hospitalet de Llobregat", "08")!;
    expect(m.label).toBe("Valor tasado medio de la zona (tasaciones para hipoteca) · L'Hospitalet de Llobregat");
    expect(m.value).toBe("3.094 €/m²");
    expect(m.note).toMatch(/segundo trimestre de 2026, 1\.114 tasaciones; \+12% interanual\. .*no el precio de venta/);
    expect(m.eurM2).toBe(3094.1);
    // La provincia mal colocada en el Excel no impide encontrarlo: se busca también fuera de ella.
    expect(valorTasadoMetric(rows, "Palma", "07")?.eurM2).toBe(3814.5);
    expect(valorTasadoMetric(rows.map((r) => ({ ...r, province_code: "17" })), "Barcelona", "08")?.eurM2).toBe(4601.8);
    expect(valorTasadoMetric(rows, "Sabadell", "08")).toBeNull();
  });
});

import "server-only";
import { cached } from "./http";
import { soda, SODA, num } from "./soda";

/** Renta media de los contratos de alquiler (fianzas depositadas en l'Incasòl), último periodo trimestral. */
export async function rentBarcelona(): Promise<{ eur: number; contracts: number | null; period: string; prev: { eur: number; period: string } | null } | null> {
  return cached("incasol-lloguer", "08019", 24 * 7, async () => {
    const rows = await soda<Record<string, string>>(SODA.lloguerMunicipi, {
      select: "any,periode,renda,habitatges",
      // tram_preus clasifica el municipio («> 600», «> 650 euros/mes»), no filtra contratos.
      where: "codi_territorial='08019'",
      order: "any DESC",
      limit: 40,
    });
    // Solo trimestres (gener-març, abril-juny…), no acumulados semestrales o anuales.
    const Q = ["gener-març", "abril-juny", "juliol-setembre", "octubre-desembre"];
    const q = rows.filter((r) => Q.includes(r.periode)).sort((a, b) => Number(b.any) - Number(a.any) || Q.indexOf(b.periode) - Q.indexOf(a.periode));
    if (!q.length) return null;
    const cur = q[0];
    const prev = q.find((r) => r.periode === cur.periode && Number(r.any) === Number(cur.any) - 1);
    return {
      eur: num(cur.renda) ?? 0,
      contracts: num(cur.habitatges),
      period: `${cur.periode} ${cur.any}`,
      prev: prev ? { eur: num(prev.renda) ?? 0, period: `${prev.periode} ${prev.any}` } : null,
    };
  });
}

/** Clasificación del municipio en las áreas de política de vivienda (zona de mercado residencial tensionado). */
export async function housingAreas(municipalityCode = "08019"): Promise<{ tensioned: string | null; hpo: string | null } | null> {
  return cached("gencat-arees-habitatge", municipalityCode, 24 * 30, async () => {
    const rows = await soda<Record<string, string>>(SODA.areesHabitatge, { where: `codmuni='${municipalityCode}'`, limit: 1 });
    if (!rows.length) return null;
    return { tensioned: rows[0].zona_de_mercat_residencial_tensat ?? null, hpo: rows[0].hpo ?? null };
  });
}

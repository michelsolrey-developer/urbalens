import "server-only";
import { cached } from "./http";
import { soda, SODA, num } from "./soda";

/**
 * Hechos penales conocidos por área básica policial (Mossos d'Esquadra · Dades Obertes).
 * En Barcelona cada distrito es un ABP. Es un dato de distrito, no de calle.
 */
export type CrimeStat = { abp: string; year: number; known: number; prevYear: number | null; prevKnown: number | null; rank: number; of: number };

type Row = { rea_b_sica_policial_abp: string; any: string; sum_coneguts: string };

const BCN_DISTRICTS = ["Ciutat Vella", "Eixample", "Sants-Montjuïc", "Les Corts", "Sarrià-Sant Gervasi", "Gràcia", "Horta-Guinardó", "Nou Barris", "Sant Andreu", "Sant Martí"];
const norm = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z]/g, "");

export async function crimeForDistrict(district: string, today = new Date()): Promise<CrimeStat | null> {
  const y = today.getFullYear();
  const rows = await cached("mossos-fets", String(y), 24 * 7, () =>
    soda<Row>(SODA.fetsPenals, {
      select: "rea_b_sica_policial_abp,any,sum(coneguts)",
      where: `any >= '${y - 2}' AND regi_policial_rp like '%Barcelona%'`,
      group: "rea_b_sica_policial_abp,any",
      limit: 500,
    }, 20_000),
  );
  const target = norm(district);
  const isBcn = (abp: string) => BCN_DISTRICTS.some((d) => norm(abp).includes(norm(d)));
  const bcn = rows.filter((r) => isBcn(r.rea_b_sica_policial_abp));
  const mine = bcn.filter((r) => norm(r.rea_b_sica_policial_abp).includes(target));
  if (!mine.length) return null;
  // Último año completo: el año en curso aún no ha terminado.
  const full = y - 1;
  const at = (yr: number) => mine.find((r) => Number(r.any) === yr);
  const cur = at(full) ?? mine.sort((a, b) => Number(b.any) - Number(a.any))[0];
  const prev = at(Number(cur.any) - 1);
  const ranking = bcn.filter((r) => r.any === cur.any).sort((a, b) => (num(b.sum_coneguts) ?? 0) - (num(a.sum_coneguts) ?? 0));
  return {
    abp: cur.rea_b_sica_policial_abp,
    year: Number(cur.any),
    known: num(cur.sum_coneguts) ?? 0,
    prevYear: prev ? Number(prev.any) : null,
    prevKnown: prev ? num(prev.sum_coneguts) : null,
    rank: ranking.findIndex((r) => r.rea_b_sica_policial_abp === cur.rea_b_sica_policial_abp) + 1,
    of: ranking.length,
  };
}

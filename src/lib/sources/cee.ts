import "server-only";
import { cached } from "./http";
import { soda, SODA, soql, num } from "./soda";
import { normFloor } from "./bcn-opendata";

/**
 * Certificados de eficiencia energética registrados (ICAEN · Dades Obertes de Catalunya).
 * El dataset trae la referencia catastral del inmueble («0427610DF3802G 0001MJ»), planta y puerta.
 */
export type CeeRecord = {
  floor: string | null;
  door: string | null;
  rating: string | null;        // letra de consumo de energía primaria no renovable
  emissionsRating: string | null;
  primaryKwhM2: number | null;  // kWh/m²·año, energía primaria no renovable
  finalKwhM2: number | null;    // kWh/m²·año, energía final
  costEurM2: number | null;     // €/m²·año estimado por el certificador
  m2: number | null;
  date: string | null;
  reason: string | null;
  rehab: boolean;
  iteReport: string | null;     // el certificador indica si el edificio tiene informe ITE
};

type Row = Record<string, string | undefined>;

export function mapCee(r: Row): CeeRecord {
  return {
    floor: r.pis ?? null,
    door: r.porta ?? null,
    rating: r.qualificaci_de_consum_d ?? null,
    emissionsRating: r.qualificacio_d_emissions ?? null,
    primaryKwhM2: num(r.energia_prim_ria_no_renovable),
    finalKwhM2: num(r.consum_d_energia_final),
    costEurM2: num(r.cost_anual_aproximat_d_energia),
    m2: num(r.metres_cadastre),
    date: r.data_entrada?.slice(0, 10) ?? null,
    reason: r.motiu_de_la_certificacio ?? null,
    rehab: r.rehabilitacio_energetica === "SI",
    iteReport: r.informe_ins_tecnica_edifici ?? null,
  };
}

export async function certificatesForParcel(parcelRef: string): Promise<CeeRecord[]> {
  return cached("cee", parcelRef, 24 * 7, async () => {
    const rows = await soda<Row>(SODA.certificatsEnergetics, {
      select: "pis,porta,qualificaci_de_consum_d,qualificacio_d_emissions,energia_prim_ria_no_renovable,consum_d_energia_final,cost_anual_aproximat_d_energia,metres_cadastre,data_entrada,motiu_de_la_certificacio,rehabilitacio_energetica,informe_ins_tecnica_edifici",
      where: `starts_with(referencia_cadastral, ${soql(parcelRef)})`,
      order: "data_entrada DESC",
      limit: 500,
    });
    return rows.map(mapCee);
  });
}

/** Certificado más reciente del piso concreto, si existe. */
export function pickUnitCertificate(list: CeeRecord[], floor?: string | null, door?: string | null): CeeRecord | null {
  if (!floor) return null;
  return list.find((c) => normFloor(c.floor) === normFloor(floor) && normFloor(c.door) === normFloor(door)) ?? null;
}

/** Reparto de letras del edificio (último certificado por piso). */
export function buildingRatings(list: CeeRecord[]): Record<string, number> {
  const latest = new Map<string, CeeRecord>();
  for (const c of list) {
    const k = `${normFloor(c.floor)}|${normFloor(c.door)}`;
    if (!latest.has(k)) latest.set(k, c); // la lista viene ordenada por fecha descendente
  }
  const out: Record<string, number> = {};
  for (const c of latest.values()) if (c.rating) out[c.rating] = (out[c.rating] ?? 0) + 1;
  return out;
}

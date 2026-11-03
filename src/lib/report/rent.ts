/**
 * Comprobación de renta en zona tensionada (Cataluña, 2026). Información, no asesoramiento jurídico.
 * - Gran tenedor (5+ viviendas): límite = índice de referencia.
 * - Pequeño propietario: límite = renta del contrato anterior actualizada.
 * - Temporada: limitada al índice desde la ley publicada en el DOGC el 2/1/2026.
 * - Actualización anual máxima 2026: 2,14% (solo si el contrato la prevé).
 */
export const ANNUAL_UPDATE_CAP_2026 = 0.0214;

export type RentInput = {
  usefulM2: number;
  askedRent: number;
  indexEurM2: number;
  contract: "habitual" | "temporada";
  owner: "gran" | "pequeno" | "desconocido";
  previousRent?: number;
};

export type RentResult = {
  limit: number;
  basis: "indice" | "renta_anterior";
  over: number;          // €/mes por encima (negativo = margen)
  overPct: number;
  overYear: number;
  notes: string[];
};

export function checkRent(i: RentInput): RentResult {
  const index = Math.round((i.indexEurM2 * i.usefulM2) / 5) * 5;
  const usePrevious = i.owner === "pequeno" && i.contract === "habitual" && !!i.previousRent;
  const limit = usePrevious ? Math.round(i.previousRent! * (1 + ANNUAL_UPDATE_CAP_2026)) : index;
  const over = i.askedRent - limit;
  const notes: string[] = [];
  if (i.contract === "temporada") notes.push("Desde 2026 los alquileres de temporada en zona tensionada también están limitados al índice. Si vas a vivir ahí de forma habitual, el contrato de temporada no debería usarse.");
  if (i.owner === "desconocido") notes.push("Si el propietario tiene 5 o más viviendas se aplica el índice; si es pequeño propietario, la renta del contrato anterior. Pregúntalo antes de firmar.");
  if (i.owner === "pequeno" && i.contract === "habitual" && !i.previousRent) notes.push("Para un pequeño propietario el límite es la renta anterior. Sin ese dato mostramos el índice como referencia.");
  notes.push("La actualización anual máxima en 2026 es del 2,14%, y solo si el contrato la prevé.");
  return {
    limit,
    basis: usePrevious ? "renta_anterior" : "indice",
    over,
    overPct: limit ? Math.round((over / limit) * 100) : 0,
    overYear: Math.max(0, over) * 12,
    notes,
  };
}

import "server-only";
import { cached } from "./http";
import { soda, SODA, soql, num } from "./soda";

/**
 * Registre de Turisme de Catalunya (Generalitat). Se consultan solo campos no personales:
 * nunca titular, NIF ni razón social.
 */
export type TourismEntry = { type: string | null; status: string | null; floor: string | null; door: string | null; registry: string | null; places: number | null };

export async function tourismForParcel(parcelRef: string): Promise<TourismEntry[]> {
  return cached("registre-turisme", parcelRef, 24 * 7, async () => {
    const rows = await soda<Record<string, string>>(SODA.registreTurisme, {
      select: "tipus_establiment,estat,pis,porta,n_mero_inscripci,total_places",
      where: `starts_with(referencia_cadastral, ${soql(parcelRef)})`,
      limit: 200,
    });
    return rows.map((r) => ({ type: r.tipus_establiment ?? null, status: r.estat ?? null, floor: r.pis ?? null, door: r.porta ?? null, registry: r.n_mero_inscripci ?? null, places: num(r.total_places) }));
  });
}

export const isActive = (e: TourismEntry) => !e.status || /alta|actiu|activ/i.test(e.status);

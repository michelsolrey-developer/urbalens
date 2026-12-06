/**
 * Visitas en jornadas: huecos que puede reservar el interesado desde su enlace. Se ofrecen primero los días
 * en los que ya hay visitas a ese inmueble (y, dentro del día, los huecos pegados a ellas), para agrupar las
 * visitas en pocas tardes en lugar de repartirlas por toda la semana. Puro: se prueba en visits.test.ts.
 */
import { madridDay, madridDayStartIso, madridParts } from "@/lib/time";
import { madridAt } from "./intake-core";

export type VisitSettings = { days: number[]; start_time: string; end_time: string; slot_minutes: number; max_per_day: number };
export const DEFAULT_VISIT_SETTINGS: VisitSettings = { days: [1, 2, 3, 4, 5], start_time: "17:00", end_time: "20:00", slot_minutes: 20, max_per_day: 6 };
export const WEEKDAY: string[] = ["", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado", "domingo"];

/** Día de la semana en Madrid (1 = lunes … 7 = domingo). */
const isoWeekday = (dayStartIso: string) => { const d = new Date(new Date(dayStartIso).getTime() + 12 * 3_600_000).getUTCDay(); return d === 0 ? 7 : d; };
const hm = (t: string) => t.slice(0, 5);
const minutes = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

export type Day = { day: string; weekday: number; slots: string[]; grouped: boolean };

export function availableDays(o: { settings: VisitSettings; now: Date; horizonDays?: number; takenAgency: string[]; takenAsset: string[]; minNoticeMinutes?: number; maxDays?: number }): Day[] {
  const s = o.settings, step = Math.max(10, s.slot_minutes);
  const taken = new Set(o.takenAgency.map((x) => new Date(x).toISOString()));
  const asset = o.takenAsset.map((x) => new Date(x).getTime());
  const earliest = o.now.getTime() + (o.minNoticeMinutes ?? 120) * 60_000;
  const today = madridDay(o.now);
  const out: Day[] = [];
  for (let i = 0; i < (o.horizonDays ?? 14); i++) {
    const p = madridParts(new Date(new Date(madridDayStartIso(today)).getTime() + (i * 24 + 12) * 3_600_000));
    const day = `${p.y}-${String(p.m).padStart(2, "0")}-${String(p.d).padStart(2, "0")}`;
    const start = madridDayStartIso(day);
    const wd = isoWeekday(start);
    if (!s.days.includes(wd)) continue;
    const dayTaken = o.takenAgency.filter((x) => madridDay(x) === day).length;
    if (dayTaken >= s.max_per_day) continue;
    const assetToday = asset.filter((t) => madridDay(new Date(t)) === day);
    const slots: string[] = [];
    for (let m = minutes(s.start_time); m + step <= minutes(s.end_time); m += step) {
      const at = madridAt(start, `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`);
      if (new Date(at).getTime() < earliest || taken.has(at)) continue;
      slots.push(at);
    }
    if (!slots.length) continue;
    // Dentro de un día con visitas a este inmueble, primero los huecos pegados a ellas.
    const near = (at: string) => assetToday.length ? Math.min(...assetToday.map((t) => Math.abs(new Date(at).getTime() - t))) : 0;
    const ordered = assetToday.length ? [...slots].sort((a, b) => near(a) - near(b) || a.localeCompare(b)).slice(0, s.max_per_day - dayTaken).sort() : slots.slice(0, Math.max(1, s.max_per_day - dayTaken) * 2);
    out.push({ day, weekday: wd, slots: ordered, grouped: assetToday.length > 0 });
  }
  // Primero las jornadas que ya tienen visitas a este inmueble; luego, por fecha.
  return out.sort((a, b) => Number(b.grouped) - Number(a.grouped) || a.day.localeCompare(b.day)).slice(0, o.maxDays ?? 4);
}

export const settingsLabel = (s: VisitSettings) => `${s.days.map((d) => WEEKDAY[d].slice(0, 3)).join(", ")} · ${hm(s.start_time)}–${hm(s.end_time)} · cada ${s.slot_minutes} min`;

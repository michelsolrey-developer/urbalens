/**
 * Fechas en hora de Madrid. El servidor (Vercel) trabaja en UTC: sin esto, el «hoy», el mes en curso y
 * los rangos de la agenda se desplazan una o dos horas en los cambios de día y de mes. Puro: tiene tests.
 */
const TZ = "Europe/Madrid";

/** Año, mes (1-12), día, hora y minuto de un instante en Madrid. */
export function madridParts(at: Date = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(at).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute };
}

/** «AAAA-MM» del mes en curso (o del instante dado) en Madrid. */
export const madridMonth = (at: Date | string = new Date()) => { const { y, m } = madridParts(typeof at === "string" ? new Date(at) : at); return `${y}-${String(m).padStart(2, "0")}`; };

/** «AAAA-MM-DD» de hoy (o del instante dado) en Madrid. */
export const madridDay = (at: Date | string = new Date()) => { const { y, m, d } = madridParts(typeof at === "string" ? new Date(at) : at); return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`; };

/** Instante UTC (ISO) que corresponde a las 00:00 de ese día en Madrid. */
export function madridDayStartIso(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0);
  // Desfase de Madrid en ese momento (+60 en invierno, +120 en verano).
  const p = madridParts(new Date(guess));
  const off = (Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi) - guess) / 60000;
  return new Date(guess - off * 60000).toISOString();
}

/** Los últimos «n» meses en Madrid, del más antiguo al actual: { key: "AAAA-MM", month: 0-11 }. */
export function madridMonthsBack(n: number, at: Date = new Date()) {
  const { y, m } = madridParts(at);
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - (n - 1 - i), 1));
    return { key: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`, month: d.getUTCMonth() };
  });
}

export type Neighborhood = {
  id: number;
  name: string;
  district: string | null;
  grid_col: number | null;
  grid_row: number | null;
  metrics: { noise_night_db: number; tourist_pct: number; green: number; schools: number; transit: number; buy_eur_m2: number; rent_eur_m2: number };
  metrics_source: string;
};

export const PRIORITIES = [
  ["quiet", "Silencio por la noche", "Quiet at night"],
  ["notourist", "Pocos pisos turísticos", "Few tourist flats"],
  ["green", "Zonas verdes", "Green spaces"],
  ["schools", "Colegios cerca", "Schools nearby"],
  ["transit", "Buen transporte", "Good transport"],
] as const;
export type Priority = (typeof PRIORITIES)[number][0];

const clamp = (v: number) => Math.max(0, Math.min(1, v));

export function priorityScore(n: Neighborhood, p: Priority): number {
  const m = n.metrics;
  switch (p) {
    case "quiet": return clamp((60 - m.noise_night_db) / 16);
    case "notourist": return clamp(1 - Math.min(m.tourist_pct, 12) / 12);
    case "green": return clamp(m.green / 10);
    case "schools": return clamp(m.schools / 10);
    case "transit": return clamp(m.transit / 10);
  }
}

/** Encaje 0-1: media de prioridades; fuera de presupuesto se penaliza fuerte pero no se oculta. */
export function fitScore(n: Neighborhood, prios: Priority[], mode: "buy" | "rent", budget: number, m2: number) {
  const s = prios.length ? prios.reduce((a, p) => a + priorityScore(n, p), 0) / prios.length : 0.5;
  const cost = (mode === "buy" ? n.metrics.buy_eur_m2 : n.metrics.rent_eur_m2) * m2;
  const fits = cost <= budget;
  return { score: fits ? s : s * 0.35, fits, cost };
}

export type Level = "red" | "amber" | "green" | "unknown";

export type Check = {
  id: string;
  title: string;
  level: Level;
  detail: string;
  source: string;
  /** Pregunta concreta para la visita o para el vendedor. */
  ask?: string;
  url?: string;
};

export type FutureItem = { title: string; detail: string; date: string | null; url: string | null; source: string; distanceM: number | null; scope?: "punto" | "distrito" | "ciudad" | "parcela"; amountEur?: number | null };
export type Metric = { label: string; value: string; source: string; note?: string; /** Valor tasado medio (€/m²), para comparar con el precio pedido. */ eurM2?: number; /** El mismo trimestre del año anterior. */ prevEurM2?: number; /** Tasaciones del trimestre: muchas = ciudad grande, con barrios muy distintos. */ appraisals?: number };
export type Nearby = { kind: string; label: string; name: string; distanceM: number };
export type Link = { label: string; url: string; note: string };

export type ReportSections = {
  edificio: Check[];
  riesgos: Check[];
  futuro: FutureItem[];
  mercado: Metric[];
  entorno?: Check[];
  cerca?: Nearby[];
  historia?: { year: string; url: string }[];
  consultas?: Link[];
  ayudas?: { title: string; organ: string | null; date: string | null; url: string | null }[];
  energia?: { eurPerKwh?: number; kwhPerM2Year?: number; note?: string };
  zona?: { barri: string | null; district: string | null; region?: import("@/lib/region").RegionId | null; municipality?: string | null };
  fuentes?: { source: string; ok: boolean }[];
  coste?: import("./cost").CostResult;
};

export type ReportSummary = {
  red: number;
  amber: number;
  green: number;
  unknown: number;
  issues: { level: Level; text: string }[];
};

export type ReportInput = {
  query: string;
  floor?: string;
  door?: string;
  price?: number;
  advertisedM2?: number;
  kind: "compra" | "alquiler";
};

export type Level = "red" | "amber" | "green" | "unknown";

export type Check = {
  id: string;
  title: string;
  level: Level;
  detail: string;
  source: string;
  /** Pregunta concreta para la visita o para el vendedor. */
  ask?: string;
};

export type ReportSections = {
  edificio: Check[];
  riesgos: Check[];
  futuro: { title: string; detail: string; date: string | null; url: string | null; source: string; distanceM: number }[];
  mercado: { label: string; value: string; source: string }[];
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

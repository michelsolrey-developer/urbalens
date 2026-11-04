import type { Lang } from "@/i18n/core";

/** Importe en euros: «1.234 €» en español, «€1,234» en inglés. */
export const eur = (n: number, lang: Lang = "es") => lang === "en" ? `€${Math.round(n).toLocaleString("en-GB")}` : `${Math.round(n).toLocaleString("es-ES")} €`;
export const levelChip = { red: ["no", "Revisar"], amber: ["warn", "Atención"], green: ["ok", "Correcto"], unknown: ["", "Sin dato"] } as const;
export const levelChipEn = { red: ["no", "Review"], amber: ["warn", "Caution"], green: ["ok", "OK"], unknown: ["", "No data"] } as const;
export const levelChipFor = (lang: Lang) => (lang === "en" ? levelChipEn : levelChip);

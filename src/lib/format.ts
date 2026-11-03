export const eur = (n: number) => `${Math.round(n).toLocaleString("es-ES")} €`;
export const levelChip = { red: ["no", "Revisar"], amber: ["warn", "Atención"], green: ["ok", "Correcto"], unknown: ["", "Sin dato"] } as const;

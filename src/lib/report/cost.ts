/** Coste de comprar y vivir en un piso durante N años. Funciones puras: se usan en servidor y cliente. */

export const IBI_RATE_BCN_2026 = 0.0066; // Ordenança fiscal 1.1, Barcelona 2026
export const ITP_RATE_CAT = 0.10;        // Tipo general en Cataluña (hasta 1 M€)

export type CostInput = {
  price: number;
  referenceValue?: number;     // valor de referencia del Catastro
  cadastralValue?: number;     // del recibo del IBI; si falta se estima
  usefulM2: number;
  kwhPerM2Year?: number;       // del certificado energético
  eurPerKwh?: number;
  communityMonthly?: number;
  wasteYearly?: number;
  levy?: { amount: number; year: number }; // derrama estimada (año 0-based)
  years?: number;
  inflationPct?: number;
};

export type CostRow = { ibi: number; community: number; energy: number; waste: number; levy: number };
export type CostResult = {
  years: number;
  itp: number;
  closing: number;
  entry: number;
  rows: CostRow[];
  running: CostRow;
  runningTotal: number;
  total: number;
  assumptions: string[];
};

export function closingCosts(price: number) {
  // Notaría + registro + gestoría, aproximación a los aranceles (RD 1426/1989 y 1427/1989)
  return Math.round(price * 0.006 + 600);
}

export function computeCost(i: CostInput): CostResult {
  const years = i.years ?? 10;
  const infl = (i.inflationPct ?? 2.5) / 100;
  const assumptions: string[] = [];
  const itpBase = Math.max(i.price, i.referenceValue ?? 0);
  const itp = itpBase * (i.price > 1_000_000 ? 0.11 : ITP_RATE_CAT);
  const closing = closingCosts(i.price);

  let vc = i.cadastralValue;
  if (!vc) {
    vc = i.price * 0.19;
    assumptions.push("Valor catastral estimado (19% del precio). Sube el recibo del IBI para el dato exacto.");
  }
  const kwh = i.kwhPerM2Year ?? 150;
  if (!i.kwhPerM2Year) assumptions.push("Consumo energético estimado en 150 kWh/m²·año. Sube el certificado para afinarlo.");
  const eur = i.eurPerKwh ?? 0.2;
  const community = (i.communityMonthly ?? 60) * 12;
  if (i.communityMonthly == null) assumptions.push("Comunidad estimada en 60 €/mes.");
  const waste = i.wasteYearly ?? 120;

  const ibi0 = vc * IBI_RATE_BCN_2026;
  // El certificado da energía primaria; aproximamos la final con un factor 0,55
  const energy0 = kwh * i.usefulM2 * 0.55 * eur;

  const rows: CostRow[] = [];
  for (let y = 0; y < years; y++) {
    const f = Math.pow(1 + infl, y);
    rows.push({
      ibi: ibi0 * f,
      community: community * f,
      energy: energy0 * f,
      waste: waste * f,
      levy: i.levy && i.levy.year === y ? i.levy.amount : 0,
    });
  }
  const sum = (k: keyof CostRow) => rows.reduce((a, r) => a + r[k], 0);
  const running: CostRow = { ibi: sum("ibi"), community: sum("community"), energy: sum("energy"), waste: sum("waste"), levy: sum("levy") };
  const runningTotal = Object.values(running).reduce((a, b) => a + b, 0);
  const entry = itp + closing;
  return { years, itp, closing, entry, rows, running, runningTotal, total: i.price + entry + runningTotal, assumptions };
}

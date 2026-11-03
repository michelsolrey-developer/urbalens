import "server-only";
import { cached, fetchText } from "./http";

/**
 * Precio de la electricidad (PVPC 2.0TD, península) del archivo público de ESIOS / Red Eléctrica.
 * Devuelve la media del término de energía en €/kWh de los últimos días disponibles.
 */
const ARCHIVE = "https://api.esios.ree.es/archives/70/download_json?locale=es&date=";

export function averagePcb(json: { PVPC?: { PCB?: string }[] }): number | null {
  const vals = (json.PVPC ?? []).map((h) => Number(String(h.PCB ?? "").replace(",", "."))).filter((v) => Number.isFinite(v) && v > 0);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length / 1000; // €/MWh → €/kWh
}

export async function pvpcEurKwh(today = new Date()): Promise<{ eurKwh: number; days: number; from: string; to: string } | null> {
  const key = today.toISOString().slice(0, 10);
  return cached("pvpc", key, 24, async () => {
    const days: { date: string; v: number }[] = [];
    for (let i = 1; i <= 7; i++) {
      const d = new Date(today.getTime() - i * 86_400_000).toISOString().slice(0, 10);
      try {
        const v = averagePcb(JSON.parse(await fetchText("pvpc", ARCHIVE + d, { timeoutMs: 8_000 })));
        if (v) days.push({ date: d, v });
      } catch { /* día no publicado */ }
    }
    if (!days.length) return null;
    return { eurKwh: days.reduce((a, b) => a + b.v, 0) / days.length, days: days.length, from: days.at(-1)!.date, to: days[0].date };
  });
}

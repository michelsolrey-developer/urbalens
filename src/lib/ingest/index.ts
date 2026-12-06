import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Job } from "./types";
import { ingestHutDensity, ingestNoise, ingestNoiseSensors, ingestPremises, ingestTouristFlats, ingestZbe } from "./jobs-bcn";
import { ingestBdns, ingestBicing, ingestBoe, ingestContractsCat, ingestDogc, ingestPlacsp } from "./jobs-feeds";
import { ingestOsm, ingestTmb } from "./jobs-pois";
import { ingestValorTasado } from "./jobs-mivau";
import { ingestBcnEquipments, ingestIncome, ingestTransports, ingestWorks } from "./jobs-bcn-extra";

/** Todas las ingestas programadas. Cada grupo corre en su propia invocación del cron (máx. 300 s). */
export const JOBS: Job[] = [
  { id: "opendata-bcn:huts", label: "Pisos turísticos con licencia (Ajuntament)", en: "Licensed tourist flats (City Council)", kind: "CKAN", group: "semanal-a", run: ingestTouristFlats },
  { id: "opendata-bcn:locals", label: "Censo de locales en planta baja (Ajuntament)", en: "Ground-floor premises census (City Council)", kind: "CKAN", group: "semanal-a", run: ingestPremises },
  { id: "opendata-bcn:zbe", label: "Zona de Bajas Emisiones (Ajuntament)", en: "Low Emission Zone (City Council)", kind: "GPKG", group: "semanal-b", run: ingestZbe },
  { id: "opendata-bcn:densitat-huts", label: "Densidad de pisos turísticos por manzana (Ajuntament)", en: "Tourist flat density by block (City Council)", kind: "GPKG", group: "semanal-b", run: ingestHutDensity },
  { id: "opendata-bcn:soroll", label: "Mapa estratégico de ruido por tramo (Ajuntament)", en: "Strategic noise map by street section (City Council)", kind: "GPKG", group: "semanal-b", run: ingestNoise },
  { id: "opendata-bcn:sensors-soroll", label: "Sensores de ruido (Ajuntament)", en: "Noise sensors (City Council)", kind: "CKAN", group: "semanal-b", run: ingestNoiseSensors },
  { id: "opendata-bcn:equipaments", label: "Equipamientos municipales: educación, salud, mercados, bibliotecas (Ajuntament)", en: "Municipal facilities: education, health, markets, libraries (City Council)", kind: "CKAN", group: "semanal-b", run: ingestBcnEquipments },
  { id: "opendata-bcn:transports", label: "Estaciones de metro, tren y tranvía (Ajuntament)", en: "Metro, train and tram stations (City Council)", kind: "CKAN", group: "semanal-b", run: ingestTransports },
  { id: "opendata-bcn:obres", label: "Obras municipales en la vía pública (Ajuntament)", en: "Municipal street works (City Council)", kind: "CKAN", group: "diario", run: ingestWorks },
  { id: "opendata-bcn:renda", label: "Renta disponible de los hogares por barrio (Ajuntament)", en: "Household disposable income by neighbourhood (City Council)", kind: "CKAN", group: "semanal-a", run: ingestIncome },
  { id: "osm:equipaments", label: "Equipamientos y transporte (OpenStreetMap)", en: "Facilities and transport (OpenStreetMap)", kind: "API", group: "semanal-c", run: ingestOsm },
  { id: "tmb", label: "Estaciones de metro (TMB)", en: "Metro stations (TMB)", kind: "API", group: "semanal-c", run: ingestTmb },
  { id: "bicing", label: "Estaciones de Bicing (GBFS)", en: "Bicing stations (GBFS)", kind: "GBFS", group: "diario", run: ingestBicing },
  { id: "gencat:contractacio", label: "Contratos de obras en Barcelona (Generalitat)", en: "Works contracts in Barcelona (Generalitat)", kind: "SODA", group: "diario", run: ingestContractsCat },
  { id: "placsp", label: "Licitaciones del sector público estatal (PLACSP)", en: "National public sector tenders (PLACSP)", kind: "ATOM", group: "diario", run: ingestPlacsp },
  { id: "boe", label: "BOE: disposiciones sobre Barcelona", en: "BOE: provisions about Barcelona", kind: "API", group: "diario", run: ingestBoe },
  { id: "dogc", label: "DOGC: urbanismo y vivienda en Barcelona", en: "DOGC: planning and housing in Barcelona", kind: "SODA", group: "diario", run: ingestDogc },
  { id: "mivau:valor-tasado", label: "Valor tasado medio de la vivienda por municipio (Ministerio de Vivienda)", en: "Average appraised home value by municipality (Housing Ministry)", kind: "XLS", group: "semanal-c", run: ingestValorTasado },
  { id: "bdns", label: "Ayudas a la rehabilitación y vivienda (BDNS)", en: "Renovation and housing grants (BDNS)", kind: "API", group: "diario", run: ingestBdns },
];

export type JobReport = { id: string; label: string; ok: boolean; rows: number; detail?: string; ms: number };

export async function runIngest(opts: { group?: Job["group"]; only?: string[] } = {}): Promise<JobReport[]> {
  const db = createAdminClient();
  const jobs = JOBS.filter((j) => (!opts.group || j.group === opts.group) && (!opts.only?.length || opts.only.includes(j.id)));
  const out: JobReport[] = [];
  for (const job of jobs) {
    const t0 = Date.now();
    try {
      const r = await job.run(db);
      out.push({ id: job.id, label: job.label, ok: true, rows: r.rows, detail: r.detail, ms: Date.now() - t0 });
    } catch (e) {
      out.push({ id: job.id, label: job.label, ok: false, rows: 0, detail: e instanceof Error ? e.message.slice(0, 400) : String(e), ms: Date.now() - t0 });
    }
    const last = out.at(-1)!;
    await db.from("source_status").upsert({ source: job.id, label: job.label, kind: job.kind, ok: last.ok, rows: last.rows, detail: last.detail ?? null, checked_at: new Date().toISOString() });
  }
  return out;
}

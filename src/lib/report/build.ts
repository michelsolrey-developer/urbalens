import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getByRef, getCoordsByRef, getParcelAt, pickUnit, normalizeRc, RC_REGEX, type CatastroUnit } from "@/lib/sources/catastro";
import { geocode, splitFloorDoor } from "@/lib/sources/geocode";
import { wmsFeatureInfo, WMS } from "@/lib/sources/wms";
import { SourceError } from "@/lib/sources/http";
import { normFloor } from "@/lib/sources/bcn-opendata";
import { iteCheck } from "./ite";
import { computeCost } from "./cost";
import { summarize } from "./summary";
import type { Check, ReportInput, ReportSections } from "./types";

export type ResolvedProperty = {
  ref: string;            // 20 si se identificó el piso, 14 si solo el edificio
  parcelRef: string;
  address: string;
  lat: number;
  lon: number;
  unit: CatastroUnit | null;
  units: CatastroUnit[];  // todos los inmuebles de la parcela (para elegir piso)
};

/** Dirección o referencia catastral → inmueble identificado en Catastro con coordenadas. */
export async function resolveProperty(input: ReportInput): Promise<ResolvedProperty> {
  const raw = normalizeRc(input.query);
  if (RC_REGEX.test(raw)) {
    const parcel = await getByRef(raw);
    const { lat, lon } = await getCoordsByRef(raw);
    const unit = raw.length === 20 ? parcel.units.find((u) => u.ref === raw) ?? parcel.units[0] ?? null : pickUnit(parcel.units, input.floor, input.door);
    return { ref: unit?.ref ?? raw, parcelRef: raw.slice(0, 14), address: unit?.address ?? parcel.address ?? raw, lat, lon, unit, units: parcel.units };
  }
  const split = splitFloorDoor(input.query);
  const floor = input.floor ?? split.floor;
  const door = input.door ?? split.door;
  const g = await geocode(split.street);
  const { parcelRef, address } = await getParcelAt(g.lat, g.lon);
  const parcel = await getByRef(parcelRef);
  const unit = pickUnit(parcel.units, floor, door);
  return { ref: unit?.ref ?? parcelRef, parcelRef, address: address ?? g.label, lat: g.lat, lon: g.lon, unit, units: parcel.units };
}

const NIGHTLIFE = /\bbars?\b|restaura|karaoke/i;

async function buildingChecks(p: ResolvedProperty, input: ReportInput): Promise<Check[]> {
  const db = createAdminClient();
  const checks: Check[] = [];
  const year = p.unit?.yearBuilt ?? p.units.find((u) => u.yearBuilt)?.yearBuilt;

  // Pisos turísticos en el mismo edificio (≈ 20 m del centro de parcela)
  const { count: hutTotal } = await db.from("tourist_flats").select("id", { count: "exact", head: true });
  if (!hutTotal) {
    checks.push({ id: "huts", title: "Pisos turísticos en el edificio", level: "unknown", detail: "Datos aún no cargados (ejecuta la ingesta).", source: "Open Data BCN" });
  } else {
    const { data: huts } = await db.rpc("tourist_flats_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 20 });
    const list = (huts ?? []) as { floor: string | null; door: string | null }[];
    const n = list.length;
    const units = p.units.length || undefined;
    const thisOne = !!p.unit && !!normFloor(p.unit.floor) && list.some((h) => normFloor(h.floor) === normFloor(p.unit!.floor) && normFloor(h.door) === normFloor(p.unit!.door));
    const floors = [...new Set(list.map((h) => h.floor).filter(Boolean))].sort();
    checks.push({
      id: "huts",
      title: "Pisos turísticos en el edificio",
      level: thisOne || n >= 2 ? "red" : n === 1 ? "amber" : "green",
      detail: thisOne
        ? "Este piso consta con licencia de vivienda de uso turístico."
        : n ? `${n} vivienda(s) de uso turístico con licencia${units ? ` en un edificio de ${units} inmuebles` : ""}${floors.length ? ` (planta ${floors.join(", ")})` : ""}.` : "Ninguna vivienda turística con licencia en el edificio.",
      source: "Open Data BCN · habitatges d'ús turístic",
      ask: thisOne ? "Pregunta si la licencia se transmite con la compra y si está al día." : n ? "¿Ha habido quejas en la comunidad? ¿Hay acuerdos de la junta sobre pisos turísticos?" : undefined,
    });
  }

  // Locales en planta baja: cruce exacto por parcela catastral; si no hay, por proximidad.
  const { count: premTotal } = await db.from("ground_floor_premises").select("id", { count: "exact", head: true });
  if (premTotal) {
    type Prem = { activity: string | null; activity_group: string | null; nightlife?: boolean; vacant?: boolean };
    const { data: inParcel } = await db.rpc("premises_in_parcel", { p_parcel_ref: p.parcelRef });
    let prem = (inParcel ?? []) as Prem[];
    if (!prem.length) {
      const { data: near } = await db.rpc("premises_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 15 });
      prem = (near ?? []) as Prem[];
    }
    const active = prem.filter((x) => !x.vacant);
    const night = active.filter((x) => x.nightlife || /musical|discoteca|pub\b|actuaci/i.test(x.activity ?? ""));
    const food = active.filter((x) => !night.includes(x) && NIGHTLIFE.test(x.activity ?? ""));
    const names = [...new Set(active.map((x) => x.activity).filter(Boolean))].slice(0, 3);
    const vacant = prem.length - active.length;
    checks.push({
      id: "planta-baja",
      title: "Local en planta baja",
      level: night.length ? "red" : food.length ? "amber" : "green",
      detail: active.length
        ? `Actividad: ${names.join(", ")}${vacant ? `; ${vacant} local(es) vacío(s)` : ""}.`
        : vacant ? `${vacant} local(es) vacío(s), en venta o alquiler: puede abrir cualquier actividad permitida.` : "Sin locales registrados en la planta baja.",
      source: "Open Data BCN · cens de locals en planta baixa",
      ask: night.length || food.length ? "Visita el piso un viernes por la noche antes de ofertar." : vacant ? "Pregunta qué usos permite el planeamiento para ese local." : undefined,
    });
  }

  checks.push(iteCheck(year));

  // Superficie: Catastro (construida) frente al anuncio
  const built = p.unit?.builtM2;
  if (built && input.advertisedM2) {
    const diff = (input.advertisedM2 - built) / built;
    checks.push({
      id: "superficie",
      title: "Superficie anunciada",
      level: diff > 0.1 ? "red" : diff > 0.03 ? "amber" : "green",
      detail: `Anuncio ${input.advertisedM2} m² frente a ${built} m² construidos en Catastro (los útiles son menos).`,
      source: "Catastro",
      ask: diff > 0.03 ? "Pide la cédula de habitabilidad: indica los metros útiles oficiales." : undefined,
    });
  } else if (built) {
    checks.push({ id: "superficie", title: "Superficie en Catastro", level: "green", detail: `${built} m² construidos.`, source: "Catastro" });
  }

  if (p.unit?.use && !/residencial|vivienda/i.test(p.unit.use)) {
    checks.push({ id: "uso", title: "Uso catastral", level: "red", detail: `El Catastro lo registra como «${p.unit.use}», no como vivienda.`, source: "Catastro", ask: "Pregunta en el Ayuntamiento si tiene licencia de primera ocupación como vivienda." });
  }

  checks.push({ id: "cedula", title: "Cédula de habitabilidad", level: "unknown", detail: "Compruébala con la referencia catastral en el buscador de la Agència de l'Habitatge o sube la cédula.", source: "Agència de l'Habitatge de Catalunya" });

  // Catálogo de patrimonio (AMB)
  try {
    const info = await wmsFeatureInfo({ source: "amb-patrimoni", ...WMS.patrimonioAmb, lat: p.lat, lon: p.lon });
    checks.push({ id: "patrimonio", title: "Edificio catalogado", level: info ? "amber" : "green", detail: info ? "La parcela aparece en el catálogo de patrimonio: limita obras en fachada y elementos protegidos." : "No aparece en el catálogo de patrimonio.", source: "Catálogo de patrimonio · AMB" });
  } catch {
    checks.push({ id: "patrimonio", title: "Edificio catalogado", level: "unknown", detail: "Servicio no disponible ahora.", source: "Catálogo de patrimonio · AMB" });
  }
  return checks;
}

async function riskChecks(p: ResolvedProperty): Promise<Check[]> {
  const out: Check[] = [];
  try {
    const info = await wmsFeatureInfo({ source: "snczi", ...WMS.inundacionEstatal, lat: p.lat, lon: p.lon });
    out.push({ id: "inundacion", title: "Zona inundable", level: info ? "red" : "green", detail: info ? "La parcela está en una zona inundable cartografiada." : "Fuera de las zonas inundables cartografiadas.", source: "SNCZI · MITECO / IGN" });
  } catch {
    out.push({ id: "inundacion", title: "Zona inundable", level: "unknown", detail: "Servicio no disponible ahora.", source: "SNCZI · MITECO / IGN" });
  }
  out.push({ id: "sismo", title: "Peligrosidad sísmica", level: "green", detail: "Barcelona: aceleración sísmica básica 0,04 g (baja).", source: "Norma NCSE-02" });
  return out;
}

async function futureEvents(p: ResolvedProperty): Promise<ReportSections["futuro"]> {
  const db = createAdminClient();
  const { data } = await db.rpc("events_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 500 });
  return (data ?? []).map((e: { title: string; description: string | null; event_date: string | null; url: string | null; source: string; distance_m: number }) => ({
    title: e.title, detail: e.description ?? "", date: e.event_date, url: e.url, source: e.source, distanceM: Math.round(e.distance_m),
  }));
}

/** Crea y guarda un informe completo. Las fuentes que fallan quedan como «desconocido», nunca rompen el informe. */
export async function createReport(input: ReportInput, userId: string | null) {
  const db = createAdminClient();
  const p = await resolveProperty(input);

  const { data: prop, error: propErr } = await db
    .from("properties")
    .upsert({
      ref_catastral: p.ref,
      address: p.address,
      municipality: "Barcelona",
      floor: p.unit?.floor ?? null,
      door: p.unit?.door ?? null,
      use: p.unit?.use ?? null,
      built_m2: p.unit?.builtM2 ?? null,
      year_built: p.unit?.yearBuilt ?? p.units.find((u) => u.yearBuilt)?.yearBuilt ?? null,
      lat: p.lat,
      lon: p.lon,
      geom: `SRID=4326;POINT(${p.lon} ${p.lat})`,
      catastro: { units: p.units.length, unit: p.unit },
      updated_at: new Date().toISOString(),
    }, { onConflict: "ref_catastral" })
    .select("id")
    .single();
  if (propErr) throw new Error(propErr.message);

  const [edificio, riesgos, futuro] = await Promise.all([buildingChecks(p, input), riskChecks(p), futureEvents(p)]);
  const sections: ReportSections = { edificio, riesgos, futuro, mercado: [] };
  const useful = p.unit?.builtM2 ? Math.round(p.unit.builtM2 * 0.85) : 70;
  if (input.kind === "compra" && input.price) {
    sections.coste = computeCost({ price: input.price, usefulM2: useful });
  }
  const summary = summarize([...edificio, ...riesgos]);

  const { data: rep, error } = await db
    .from("reports")
    .insert({ property_id: prop.id, user_id: userId, kind: input.kind, status: "ready", input, sections, summary })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: rep.id as string, needsUnit: !p.unit && p.units.length > 1, units: p.units };
}

export function friendlyError(e: unknown): string {
  if (e instanceof SourceError) {
    if (e.source === "geocoder") return "No encontramos esa dirección. Prueba con calle, número y «Barcelona», o con la referencia catastral.";
    if (e.source === "catastro") return `El Catastro no ha devuelto datos para ese inmueble (${e.message.replace(/^\[catastro\]\s*/, "")}).`;
    return "Una fuente pública no responde ahora mismo. Vuelve a intentarlo en unos minutos.";
  }
  return "No hemos podido generar el informe. Vuelve a intentarlo.";
}

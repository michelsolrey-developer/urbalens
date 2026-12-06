import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { getByRef, getCoordsByRef, getParcelAt, pickUnit, normalizeRc, RC_REGEX, type CatastroUnit } from "@/lib/sources/catastro";
import { geocode, splitFloorDoor } from "@/lib/sources/geocode";
import { floodAt, geoRiskAt, orthoUrl, ORTO_YEARS, plansAt, zoningAt } from "@/lib/sources/wms";
import { SourceError } from "@/lib/sources/http";
import { normFloor } from "@/lib/sources/bcn-opendata";
import { buildingRatings, certificatesForParcel, pickUnitCertificate, type CeeRecord } from "@/lib/sources/cee";
import { tourismForParcel, isActive } from "@/lib/sources/turisme";
import { getInspireBuilding, USE_LABEL, type InspireBuilding } from "@/lib/sources/catastro-inspire";
import { airNear, AIR_GUIDES } from "@/lib/sources/air";
import { crimeForDistrict } from "@/lib/sources/crime";
import { pvpcEurKwh } from "@/lib/sources/pvpc";
import { rentBarcelona, housingAreas } from "@/lib/sources/market";
import { climateNear, climateNormals } from "@/lib/sources/aemet";
import { PROVINCE_NAME, REGIONS, placeOf, provinceCode, regionOf, type Place, type RegionId } from "@/lib/region";
import { valorTasadoMetric } from "@/lib/sources/valor-tasado";
import { iteCheck } from "./ite";
import { computeCost } from "./cost";
import { summarize } from "./summary";
import type { Check, FutureItem, Link, Metric, Nearby, ReportInput, ReportSections } from "./types";

export type ResolvedProperty = {
  ref: string;            // 20 si se identificó el piso, 14 si solo el edificio
  parcelRef: string;
  address: string;
  lat: number;            // centro de la parcela según Catastro (o geocodificador si falla)
  lon: number;
  unit: CatastroUnit | null;
  units: CatastroUnit[];  // todos los inmuebles de la parcela (para elegir piso)
  /** Código INE de provincia («08»), municipio y comunidad, si se han podido saber. */
  province: string | null;
  municipality: string | null;
  region: RegionId | null;
};

/** Provincia y municipio: los da el Catastro de un inmueble concreto; en una finca con varios se pide el primero. */
async function whereIs(parcel: Awaited<ReturnType<typeof getByRef>>, postcode?: string | null) {
  let province = parcel.province ?? null, municipality = parcel.municipality ?? null;
  if ((!province || !municipality) && parcel.units[0]?.ref.length === 20) {
    const one = await getByRef(parcel.units[0].ref).catch(() => null);
    province ??= one?.province ?? null;
    municipality ??= one?.municipality ?? null;
  }
  province ??= provinceCode(postcode);
  return { province, municipality, region: regionOf(province) };
}

/** Dirección o referencia catastral → inmueble identificado en Catastro con coordenadas. */
export async function resolveProperty(input: ReportInput): Promise<ResolvedProperty> {
  const raw = normalizeRc(input.query);
  if (RC_REGEX.test(raw)) {
    const parcel = await getByRef(raw);
    const { lat, lon } = await getCoordsByRef(raw);
    const unit = raw.length === 20 ? parcel.units.find((u) => u.ref === raw) ?? parcel.units[0] ?? null : pickUnit(parcel.units, input.floor, input.door);
    return { ref: unit?.ref ?? raw, parcelRef: raw.slice(0, 14), address: unit?.address ?? parcel.address ?? raw, lat, lon, unit, units: parcel.units, ...(await whereIs(parcel)) };
  }
  const split = splitFloorDoor(input.query);
  const floor = input.floor ?? split.floor;
  const door = input.door ?? split.door;
  const g = await geocode(split.street);
  // País Vasco y Navarra tienen catastro foral: el del Estado no los cubre.
  const geoRegion = regionOf(g.postcode);
  if (geoRegion && REGIONS[geoRegion].catastro === "foral") throw new SourceError("foral", REGIONS[geoRegion].name);
  const streetNumber = split.street.match(/(\d+)\s*[A-Za-z]?\s*(?:,|$)/)?.[1] ?? null;
  const { parcelRef, address } = await getParcelAt(g.lat, g.lon, streetNumber);
  const parcel = await getByRef(parcelRef);
  const unit = pickUnit(parcel.units, floor, door);
  // El geocodificador cae en la calle; para las capas por parcela usamos el centro catastral.
  const centre = await getCoordsByRef(parcelRef).catch(() => ({ lat: g.lat, lon: g.lon }));
  return { ref: unit?.ref ?? parcelRef, parcelRef, address: address ?? g.label, lat: centre.lat, lon: centre.lon, unit, units: parcel.units, ...(await whereIs(parcel, g.postcode)) };
}

/** Ejecuta una fuente sin dejar que su fallo rompa el informe, y anota si respondió. */
function tracker() {
  const used: { source: string; ok: boolean }[] = [];
  async function run<T>(source: string, fn: () => Promise<T>): Promise<T | null> {
    try {
      const v = await fn();
      used.push({ source, ok: true });
      return v;
    } catch {
      used.push({ source, ok: false });
      return null;
    }
  }
  return { used, run };
}
type Run = ReturnType<typeof tracker>["run"];

const NIGHTLIFE = /\bbars?\b|restaura|karaoke/i;
const RATING_LEVEL: Record<string, Check["level"]> = { A: "green", B: "green", C: "green", D: "amber", E: "amber", F: "red", G: "red" };

/* ------------------------------ 01 · Edificio ------------------------------ */

async function buildingChecks(p: ResolvedProperty, input: ReportInput, run: Run, ctx: { cee: CeeRecord[] | null; inspire: InspireBuilding | null }, pl: Place): Promise<Check[]> {
  const db = createAdminClient();
  const checks: Check[] = [];
  const inspireYear = ctx.inspire?.built ? Number(ctx.inspire.built.slice(0, 4)) : undefined;
  const year = p.unit?.yearBuilt ?? p.units.find((u) => u.yearBuilt)?.yearBuilt ?? inspireYear;

  // Pisos turísticos: censo municipal (Barcelona) + Registre de Turisme de Catalunya. Fuera de Cataluña, aún no.
  const [huts, registry] = await Promise.all([
    !pl.bcn ? Promise.resolve(null) : run("Open Data BCN · habitatges d'ús turístic", async () => {
      const { count } = await db.from("tourist_flats").select("id", { count: "exact", head: true });
      if (!count) throw new Error("sin datos");
      const { data } = await db.rpc("tourist_flats_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 25 });
      return (data ?? []) as { floor: string | null; door: string | null }[];
    }),
    pl.cat ? run("Registre de Turisme de Catalunya", () => tourismForParcel(p.parcelRef)) : Promise.resolve(null),
  ]);
  if (huts || (registry && !pl.bcn)) {
    const list = huts ?? [];
    const regHuts = (registry ?? []).filter((e) => /habitatges d.ús turístic/i.test(e.type ?? "") && isActive(e));
    const n = Math.max(list.length, regHuts.length);
    const same = (f?: string | null, d?: string | null) => !!p.unit && !!normFloor(p.unit.floor) && normFloor(f) === normFloor(p.unit.floor) && normFloor(d) === normFloor(p.unit.door);
    const thisOne = list.some((h) => same(h.floor, h.door)) || regHuts.some((h) => same(h.floor, h.door));
    const floors = [...new Set([...list.map((h) => h.floor), ...regHuts.map((h) => h.floor)].filter(Boolean))].sort();
    const units = p.units.length > 1 ? p.units.length : undefined; // edificios sin división horizontal en Catastro: 1
    checks.push({
      id: "huts",
      title: "Pisos turísticos en el edificio",
      level: thisOne || n >= 2 ? "red" : n === 1 ? "amber" : "green",
      detail: thisOne
        ? "Este piso consta con licencia de vivienda de uso turístico."
        : n ? `${n} vivienda(s) de uso turístico con licencia${units ? ` en un edificio de ${units} inmuebles` : ""}${floors.length ? ` (planta ${floors.join(", ")})` : ""}.` : "Ninguna vivienda turística con licencia en el edificio.",
      source: !huts ? "Registre de Turisme de Catalunya" : registry ? "Open Data BCN · Registre de Turisme de Catalunya" : "Open Data BCN · habitatges d'ús turístic",
      ask: thisOne ? "Pregunta si la licencia se transmite con la compra y si está al día." : n ? "¿Ha habido quejas en la comunidad? ¿Hay acuerdos de la junta sobre pisos turísticos?" : undefined,
    });
  } else if (pl.cat) {
    checks.push({ id: "huts", title: "Pisos turísticos en el edificio", level: "unknown", detail: "Datos aún no cargados.", source: pl.bcn ? "Open Data BCN" : "Registre de Turisme de Catalunya" });
  } else {
    checks.push({ id: "huts", title: "Pisos turísticos en el edificio", level: "unknown", detail: `Todavía no consultamos el registro de viviendas de uso turístico de ${pl.name}.`, source: `Registro de turismo · ${pl.name}`, ask: "¿Hay pisos turísticos en la escalera? Pregunta a la comunidad y mira los anuncios de la zona (deben mostrar el número de registro)." });
  }

  // Locales en planta baja: cruce exacto por parcela; si no hay, por proximidad
  const prem = !pl.bcn ? null : await run("Open Data BCN · cens de locals en planta baixa", async () => {
    type Prem = { activity: string | null; activity_group: string | null; nightlife?: boolean; vacant?: boolean };
    const { data: inParcel } = await db.rpc("premises_in_parcel", { p_parcel_ref: p.parcelRef });
    let list = (inParcel ?? []) as Prem[];
    if (!list.length) list = ((await db.rpc("premises_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 15 })).data ?? []) as Prem[];
    return list;
  });
  if (prem) {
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

  // Inspección técnica (ITE) + lo que declaran los certificadores
  const ite = iteCheck(year);
  // Los certificadores anotan el código del informe ITE registrado del edificio.
  const iteCodes = [...new Set((ctx.cee ?? []).map((c) => c.iteReport).filter((v): v is string => !!v && /^[A-Z0-9]{6,}$/i.test(v) && !/^0+X+$|^X+$|^0+$/i.test(v)))];
  if (iteCodes.length && ite.level !== "unknown") {
    ite.detail += ` Consta un informe ITE registrado (código ${iteCodes[0]}) en los certificados energéticos del edificio.`;
    ite.ask = "Pide el informe ITE con ese código y la lista de deficiencias y plazos.";
  }
  checks.push(ite);

  // Certificado energético
  if (ctx.cee) {
    const mine = pickUnitCertificate(ctx.cee, p.unit?.floor ?? input.floor, p.unit?.door ?? input.door);
    const dist = buildingRatings(ctx.cee);
    const distText = Object.entries(dist).sort().map(([k, v]) => `${v} ${k}`).join(", ");
    if (mine?.rating) {
      checks.push({
        id: "cee",
        title: "Certificado energético",
        level: RATING_LEVEL[mine.rating] ?? "unknown",
        detail: `Letra ${mine.rating} (${mine.primaryKwhM2 ?? "—"} kWh/m²·año de energía primaria no renovable), registrado el ${mine.date}.${distText ? ` En el edificio: ${distText}.` : ""}`,
        source: "ICAEN · Dades Obertes de Catalunya",
        ask: RATING_LEVEL[mine.rating] !== "green" ? "Pregunta por ventanas, aislamiento y sistema de calefacción: es lo que más mueve la letra." : undefined,
      });
    } else {
      checks.push({
        id: "cee",
        title: "Certificado energético",
        level: "unknown",
        detail: ctx.cee.length ? `No hay certificado registrado para este piso. En el edificio hay ${ctx.cee.length} (${distText}).` : "No hay certificados registrados en el edificio.",
        source: "ICAEN · Dades Obertes de Catalunya",
        ask: "El certificado es obligatorio para vender o alquilar: pide la etiqueta y el número de registro.",
      });
    }
  } else if (!pl.cat) {
    checks.push({ id: "cee", title: "Certificado energético", level: "unknown", detail: `Todavía no consultamos el registro de certificados energéticos de ${pl.name}.`, source: `Registro de certificados · ${pl.name}`, ask: "El certificado es obligatorio para vender o alquilar: pide la etiqueta y el número de registro." });
  }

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
      ask: diff > 0.03 ? (!pl.region || REGIONS[pl.region ?? "cataluna"].cedula === "obligatoria" ? "Pide la cédula de habitabilidad: indica los metros útiles oficiales." : "Pide la escritura o la licencia de ocupación: indican los metros útiles.") : undefined,
    });
  } else if (built) {
    checks.push({ id: "superficie", title: "Superficie en Catastro", level: "green", detail: `${built} m² construidos.`, source: "Catastro" });
  }

  if (p.unit?.use && !/residencial|vivienda/i.test(p.unit.use)) {
    checks.push({ id: "uso", title: "Uso catastral", level: "red", detail: `El Catastro lo registra como «${p.unit.use}», no como vivienda. Para vivir en él hace falta que el Ayuntamiento autorice el cambio de uso; sin eso, no se puede empadronar ni pedir la cédula de habitabilidad.`, source: "Catastro", ask: "Pregunta en el Ayuntamiento si tiene licencia de primera ocupación como vivienda." });
  }

  // Edificio según Catastro INSPIRE
  if (ctx.inspire) {
    const b = ctx.inspire;
    const parts = [
      b.floorsAbove != null ? `${b.floorsAbove} plantas sobre rasante` : null,
      b.floorsBelow ? `${b.floorsBelow} bajo rasante` : null,
      b.grossM2 ? `${b.grossM2.toLocaleString("es-ES")} m² construidos en total` : null,
      b.use ? `uso principal ${USE_LABEL[b.use] ?? b.use}` : null,
    ].filter(Boolean);
    if (parts.length) checks.push({ id: "inspire", title: "El edificio en Catastro", level: "green", detail: `${parts.join(", ")}.`, source: "Catastro INSPIRE · edificios" });
  }

  // Calificación urbanística de la parcela
  const zoning = !pl.cat ? null : await run("AMB · refós de planejament (qualificacions)", () => zoningAt(p.lat, p.lon));
  if (zoning) {
    const main = zoning.find((z) => !z.system) ?? zoning[0];
    const systems = zoning.filter((z) => z.system && !/viari/i.test(z.description));
    if (main) {
      checks.push({
        id: "calificacion",
        title: "Calificación urbanística",
        level: systems.length || main.system ? "red" : "green",
        detail: main.system
          ? `La parcela está calificada como sistema (${main.code}, ${main.description}): suelo destinado a uso público, posible afectación.`
          : `Clave ${main.code}: ${main.description}.${systems.length ? ` Parte de la parcela está afectada por ${systems.map((s) => `${s.code} (${s.description})`).join(", ")}.` : ""}`,
        source: "AMB · refós del planejament metropolità",
        ask: systems.length || main.system ? "Pide un certificado de compatibilidad urbanística: una afectación puede implicar expropiación." : undefined,
      });
    }
  }

  const cedula = pl.region ? REGIONS[pl.region].cedula : "obligatoria";
  if (pl.cat) checks.push({ id: "cedula", title: "Cédula de habitabilidad", level: "unknown", detail: "Pide la cédula vigente o compruébala con la referencia catastral en la Agència de l'Habitatge.", source: "Agència de l'Habitatge de Catalunya", url: "https://habitatge.gencat.cat/ca/ambits/rehabilitacio/requisits-dels-habitatges/cedula-dhabitabilitat/" });
  else if (cedula === "obligatoria") checks.push({ id: "cedula", title: "Cédula de habitabilidad", level: "unknown", detail: `En ${pl.name} se exige la cédula de habitabilidad para vender o alquilar una vivienda. Pide la vigente.`, source: `Normativa de vivienda · ${pl.name}` });
  else if (cedula === "revisar") checks.push({ id: "cedula", title: "Cédula de habitabilidad", level: "unknown", detail: `Las fuentes no coinciden sobre si ${pl.name} exige cédula de habitabilidad para vender o alquilar vivienda usada. Confírmalo con el notario o el ayuntamiento.`, source: `Normativa de vivienda · ${pl.name}` });
  checks.push(pl.bcn
    ? { id: "patrimonio", title: "Protección patrimonial", level: "unknown", detail: "Consulta si el edificio está en el catálogo de patrimonio: limita obras en fachada y elementos protegidos.", source: "Ajuntament de Barcelona · informació urbanística", url: "https://ajuntament.barcelona.cat/informaciourbanistica/cerca/ca/" }
    : { id: "patrimonio", title: "Protección patrimonial", level: "unknown", detail: "Consulta en el ayuntamiento si el edificio está en el catálogo de patrimonio: limita obras en fachada y elementos protegidos.", source: "Ayuntamiento · catálogo de patrimonio" });
  return checks;
}

/* ------------------------------ 05 · Terreno ------------------------------ */

async function riskChecks(p: ResolvedProperty, run: Run, pl: Place): Promise<Check[]> {
  const out: Check[] = [];
  const [flood, geo] = await Promise.all([run("SNCZI · MITECO / IGN", () => floodAt(p.lat, p.lon)), pl.cat ? run("ICGC · riscos geològics", () => geoRiskAt(p.lat, p.lon)) : Promise.resolve(null)]);
  if (flood && !flood.covered) {
    out.push({
      id: "inundacion",
      title: "Zona inundable",
      level: "unknown",
      detail: pl.cat
        ? "La cartografía estatal (SNCZI) no tiene datos en este punto: las cuencas internas de Cataluña las cartografía la Agència Catalana de l'Aigua."
        : "La cartografía estatal (SNCZI) no tiene datos en este punto. Consulta el visor de la confederación hidrográfica o de la comunidad.",
      source: "SNCZI · MITECO / IGN",
      url: pl.cat ? "https://aca.gencat.cat/" : "https://sig.miteco.gob.es/snczi/",
      ask: "Pregunta si ha habido entradas de agua en garaje o bajos, sobre todo cerca de rieras.",
    });
  } else if (flood) {
    const high = flood.fluvialT10 || flood.fluvialT100;
    const any = high || flood.fluvialT500 || flood.marineT100 || flood.marineT500;
    out.push({
      id: "inundacion",
      title: "Zona inundable",
      level: high ? "red" : any ? "amber" : "green",
      detail: high
        ? `Dentro de la zona inundable fluvial de ${flood.fluvialT10 ? "10" : "100"} años de periodo de retorno.`
        : any ? `Dentro de zona inundable ${flood.fluvialT500 ? "fluvial de 500 años" : "por el mar"} (baja probabilidad).` : "Fuera de las zonas inundables cartografiadas (fluviales y marinas).",
      source: "SNCZI · MITECO / IGN",
      ask: any ? "Pregunta al seguro por la prima y si ha habido entradas de agua en garaje o bajos." : undefined,
    });
  } else out.push({ id: "inundacion", title: "Zona inundable", level: "unknown", detail: "Servicio no disponible ahora.", source: "SNCZI · MITECO / IGN" });

  if (geo) {
    const none = /NO_OBS/i.test(geo.code) || /no observada/i.test(geo.description);
    out.push({ id: "geologico", title: "Riesgos geológicos", level: none ? "green" : "amber", detail: none ? "Sin peligrosidad geológica observada (desprendimientos, deslizamientos, hundimientos)." : `${geo.description}.`, source: "ICGC · Mapa de prevenció de riscos geològics" });
  }
  out.push(pl.bcn
    ? { id: "sismo", title: "Peligrosidad sísmica", level: "green", detail: "Barcelona: aceleración sísmica básica 0,04 g (baja).", source: "Norma NCSE-02" }
    : { id: "sismo", title: "Peligrosidad sísmica", level: "unknown", detail: "Consulta la aceleración sísmica básica del municipio en el anejo 1 de la norma NCSE-02 (las zonas del sureste peninsular son las de mayor peligrosidad).", source: "Norma NCSE-02" });
  out.push({ id: "radon", title: "Radón", level: "unknown", detail: "Dato municipal: consulta la zona en el mapa del potencial de radón del CSN y el anejo del CTE DB-HS6.", source: "Consejo de Seguridad Nuclear", url: "https://www.csn.es/mapa-del-potencial-de-radon-en-espana" });
  out.push({ id: "terreno", title: "Movimiento del terreno", level: "unknown", detail: "Desplazamientos del suelo medidos por satélite (Sentinel-1). Consulta el punto en el visor europeo.", source: "Copernicus · EGMS", url: "https://egms.land.copernicus.eu/" });
  return out;
}

/* --------------------------- 06 · Entorno y cerca --------------------------- */

const POI_LABEL: Record<string, string> = {
  metro: "Metro", tren: "Tren", tranvia: "Tranvía", bicing: "Bicing", escuela: "Escuela", escuela_infantil: "Escuela infantil",
  centro_salud: "Centro de salud", hospital: "Hospital", farmacia: "Farmacia", mercado: "Mercado", supermercado: "Supermercado",
  parque: "Parque", biblioteca: "Biblioteca", polideportivo: "Polideportivo",
};

async function environment(p: ResolvedProperty, district: string | null, run: Run, pl: Place): Promise<{ checks: Check[]; nearby: Nearby[] }> {
  const db = createAdminClient();
  const checks: Check[] = [];
  const [noise, air, crime, zones, pois, climate] = await Promise.all([
    !pl.bcn ? Promise.resolve(null) : run("Open Data BCN · mapa estratègic de soroll", async () => {
      const { data } = await db.rpc("noise_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 40 });
      return (data ?? []) as { lden: number | null; ln: number | null; distance_m: number }[];
    }),
    pl.cat ? run("XVPCA · qualitat de l'aire", () => airNear(p.lat, p.lon)) : Promise.resolve(null),
    district && pl.bcn ? run("Mossos d'Esquadra · fets penals", () => crimeForDistrict(district)) : Promise.resolve(null),
    !pl.bcn ? Promise.resolve(null) : run("Open Data BCN · ZBE y densitat HUT", async () => ((await db.rpc("zones_at", { p_lat: p.lat, p_lon: p.lon })).data ?? []) as { kind: string; name: string | null; props: Record<string, unknown> }[]),
    run("OpenStreetMap · Bicing · TMB", async () => ((await db.rpc("pois_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 800 })).data ?? []) as { kind: string; name: string; distance_m: number }[]),
    process.env.AEMET_API_KEY ? run("AEMET OpenData", async () => {
      const near = await climateNear(p.lat, p.lon).catch(() => null);
      if (near || !pl.bcn) return near;
      // Red de seguridad para Barcelona: la estación de siempre si falla el inventario de estaciones.
      const bcn = await climateNormals("0201D");
      return bcn ? { ...bcn, stationName: "Barcelona", km: 0 } : null;
    }) : Promise.resolve(null),
  ]);

  if (noise?.length) {
    const lden = Math.max(...noise.map((n) => Number(n.lden ?? 0)));
    const ln = Math.max(...noise.map((n) => Number(n.ln ?? 0)));
    const noiseLevel: Check["level"] = lden >= 65 || ln >= 55 ? "red" : lden >= 55 || ln >= 45 ? "amber" : "green";
    checks.push({
      id: "ruido", title: "Ruido en la calle",
      level: noiseLevel,
      detail: `${noiseLevel === "red" ? "Calle ruidosa: el tráfico supera con margen lo que la OMS considera perjudicial." : noiseLevel === "amber" ? "Hay ruido de tráfico por encima de lo que recomienda la OMS; se nota más con las ventanas abiertas." : "Calle tranquila para estar en ciudad."} Datos: ${Math.round(lden)} dB de media en el día completo (Lden)${ln ? ` y ${Math.round(ln)} dB de noche` : ""} en el tramo de calle más cercano; la OMS recomienda menos de 53 dB y 45 dB de noche.`,
      source: "Ajuntament de Barcelona · Mapa estratègic de soroll",
      ask: lden >= 55 ? "Pregunta por la orientación de los dormitorios y el tipo de ventanas." : undefined,
    });
  }
  if (air) {
    const no2 = air.no2 ?? 0, pm = air.pm10 ?? 0;
    const airLevel: Check["level"] = no2 > AIR_GUIDES.no2.eu || pm > AIR_GUIDES.pm10.eu ? "red" : no2 > AIR_GUIDES.no2.who * 2 || pm > AIR_GUIDES.pm10.who * 2 ? "amber" : "green";
    checks.push({
      id: "aire", title: "Calidad del aire",
      level: airLevel,
      detail: `${airLevel === "red" ? "El aire de la zona supera el límite legal europeo." : airLevel === "amber" ? "El aire cumple el límite europeo, pero está bastante por encima de lo que recomienda la OMS, como en buena parte de la ciudad." : "El aire de la zona está en niveles buenos para una ciudad."} Datos: estación ${air.station} (a ${(air.distanceM / 1000).toFixed(1)} km), media de ${air.days} días de dióxido de nitrógeno (NO₂) ${air.no2 ?? "—"} µg/m³ y partículas (PM10) ${air.pm10 ?? "—"} µg/m³. Guía anual de la OMS: 10 y 15; límite de la UE: 40.`,
      source: "Generalitat · XVPCA",
    });
  }
  if (crime) {
    const trend = crime.prevKnown ? Math.round(((crime.known - crime.prevKnown) / crime.prevKnown) * 100) : null;
    checks.push({
      id: "seguridad", title: "Seguridad del distrito",
      level: crime.rank <= 2 ? "amber" : "green",
      detail: `${crime.known.toLocaleString("es-ES")} hechos penales conocidos en ${crime.year} en el área policial de ${district}${trend != null ? ` (${trend >= 0 ? "+" : ""}${trend}% respecto a ${crime.prevYear})` : ""}. Es el ${crime.rank}.º de ${crime.of} distritos por volumen. Dato de distrito, no de calle.`,
      source: "Mossos d'Esquadra · Dades Obertes",
    });
  }
  for (const z of zones ?? []) {
    if (z.kind === "zbe") checks.push({ id: "zbe", title: "Zona de Bajas Emisiones", level: "green", detail: "Dentro de la ZBE Rondes: los vehículos sin etiqueta ambiental no pueden circular los días laborables de 7 a 20 h.", source: "Ajuntament de Barcelona · ZBE" });
    if (z.kind === "hut_density") {
      const pct = Number(Object.entries(z.props).find(([k]) => /perc|pct|%|densitat/i.test(k))?.[1]);
      if (Number.isFinite(pct)) checks.push({ id: "huts-manzana", title: "Pisos turísticos en la manzana", level: pct >= 10 ? "red" : pct >= 4 ? "amber" : "green", detail: `${pct.toFixed(1)}% de las viviendas de la manzana son de uso turístico (estudio municipal).`, source: "Open Data BCN · densitat d'HUTs per illa" });
    }
  }
  if (climate?.tempAvg != null) {
    const parts = [`Temperatura media ${climate.tempAvg.toLocaleString("es-ES")} °C`, climate.tempMaxSummer != null ? `máximas de agosto ${climate.tempMaxSummer.toLocaleString("es-ES")} °C` : null, climate.tempMinWinter != null ? `mínimas de enero ${climate.tempMinWinter.toLocaleString("es-ES")} °C` : null, climate.rainMm != null ? `${Math.round(climate.rainMm)} mm de lluvia al año` : null, climate.sunHours != null ? `${Math.round(climate.sunHours).toLocaleString("es-ES")} horas de sol` : null].filter(Boolean);
    checks.push({ id: "clima", title: "Clima", level: "green", detail: `${parts.join("; ")} (normales 1991-2020, estación ${climate.stationName}${climate.km ? `, a ${climate.km} km` : ""}).`, source: "AEMET OpenData" });
  }

  const nearest = new Map<string, Nearby>();
  for (const x of pois ?? []) if (!nearest.has(x.kind) && POI_LABEL[x.kind]) nearest.set(x.kind, { kind: x.kind, label: POI_LABEL[x.kind], name: x.name, distanceM: Math.round(x.distance_m) });
  const order = Object.keys(POI_LABEL);
  return { checks, nearby: [...nearest.values()].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind)) };
}

/* ------------------------- 03 · Lo que va a pasar ------------------------- */

async function futureEvents(p: ResolvedProperty, district: string | null, run: Run, pl: Place): Promise<FutureItem[]> {
  const db = createAdminClient();
  const [near, inDistrict, plans] = await Promise.all([
    run("Eventos urbanos (500 m)", async () => ((await db.rpc("events_near", { p_lat: p.lat, p_lon: p.lon, p_radius_m: 500 })).data ?? []) as { title: string; description: string | null; event_date: string | null; url: string | null; source: string; distance_m: number }[]),
    district ? run("Licitaciones y boletines", async () => ((await db.rpc("events_in_district", { p_district: district, p_limit: 12 })).data ?? []) as { title: string; description: string | null; event_date: string | null; url: string | null; source: string; amount_eur: number | null; scope: string }[]) : Promise.resolve(null),
    pl.cat ? run("AMB · expedients del refós", () => plansAt(p.lat, p.lon)) : Promise.resolve(null),
  ]);
  const cutoff = new Date().getFullYear() - 12;
  const out: FutureItem[] = [];
  for (const pl of (plans ?? []).filter((x) => Number((x.approved ?? x.published ?? "0").slice(0, 4)) >= cutoff).slice(0, 6)) {
    out.push({ title: pl.name, detail: `Planeamiento aprobado${pl.approved ? ` el ${pl.approved}` : ""} que afecta a la parcela`, date: pl.approved, url: pl.url, source: "AMB · refós del planejament", distanceM: 0, scope: "parcela" });
  }
  for (const e of near ?? []) out.push({ title: e.title, detail: e.description ?? "", date: e.event_date, url: e.url, source: e.source, distanceM: Math.round(e.distance_m), scope: "punto" });
  for (const e of inDistrict ?? []) out.push({ title: e.title, detail: e.description ?? "", date: e.event_date, url: e.url, source: e.source, distanceM: null, scope: e.scope as FutureItem["scope"], amountEur: e.amount_eur });
  return out;
}

/* ------------------------------ Mercado y coste ------------------------------ */

async function market(run: Run, barri: { code: string | null; name: string | null }, pl: Place, where: { province: string | null; municipality: string | null }): Promise<{ metrics: Metric[]; eurPerKwh?: number }> {
  const db = createAdminClient();
  const [rent, areas, pvpc, stats, tasado] = await Promise.all([
    pl.bcn ? run("Incasòl · fiances de lloguer", () => rentBarcelona()) : Promise.resolve(null),
    pl.bcn ? run("Generalitat · àrees de política d'habitatge", () => housingAreas()) : Promise.resolve(null),
    // El PVPC publicado es el peninsular: en Baleares, Canarias, Ceuta y Melilla no aplica tal cual.
    !pl.region || REGIONS[pl.region].peninsula ? run("Red Eléctrica · PVPC", () => pvpcEurKwh()) : Promise.resolve(null),
    barri.code ? run("Open Data BCN · estadístiques per barri", async () => ((await db.from("barri_stats").select("dataset, period, value, unit, source").eq("barri_code", String(Number(barri.code) || barri.code)).order("period", { ascending: false })).data ?? [])) : Promise.resolve(null),
    where.municipality ? run("MIVAU · valor tasado de la vivienda", async () => ((await db.from("valor_tasado").select("province_code, municipality, period, eur_m2, appraisals").limit(1000)).data ?? [])) : Promise.resolve(null),
  ]);
  const m: Metric[] = [];
  const stat = (dataset: string) => (stats ?? []).find((s) => s.dataset === dataset);
  const price2 = stat("habitatges-2na-ma"), income = stat("renda-disponible-llars-bcn");
  if (price2) m.push({ label: `Precio de la vivienda de segunda mano · ${barri.name}`, value: `${Math.round(Number(price2.value)).toLocaleString("es-ES")} ${price2.unit ?? "€"}`, source: price2.source, note: `Periodo ${price2.period}.` });
  // Municipios de más de 25.000 habitantes. Referencia mientras no haya precios de compraventa reutilizables.
  const vt = tasado && where.municipality ? valorTasadoMetric(tasado, where.municipality, where.province) : null;
  if (vt) m.push(vt);
  if (income) m.push({ label: `Renta disponible de los hogares · ${barri.name}`, value: `${Math.round(Number(income.value)).toLocaleString("es-ES")} ${income.unit ?? "€"}`, source: income.source, note: `Periodo ${income.period}.` });
  if (rent) {
    const ch = rent.prev ? Math.round(((rent.eur - rent.prev.eur) / rent.prev.eur) * 100) : null;
    m.push({ label: "Alquiler medio de los contratos nuevos (Barcelona)", value: `${Math.round(rent.eur).toLocaleString("es-ES")} €/mes`, source: "Incasòl · fianzas depositadas", note: `${rent.period}${rent.contracts ? `, ${rent.contracts.toLocaleString("es-ES")} contratos` : ""}${ch != null ? `; ${ch >= 0 ? "+" : ""}${ch}% interanual` : ""}.` });
  }
  if (areas?.tensioned) m.push({ label: "Zona de mercado residencial tensionado", value: "Sí", source: "Generalitat · àrees de política d'habitatge", note: `${areas.tensioned}: el alquiler de vivienda habitual está limitado al índice de referencia.` });
  else if (!pl.bcn && pl.region) {
    // Fuera de Barcelona: lista de comunidades que han declarado zonas (MIVAU, BOE trimestral).
    m.push(REGIONS[pl.region].tensionadas
      ? { label: "Zona de mercado residencial tensionado", value: "Por confirmar", source: "MIVAU · zonas de mercado residencial tensionado", note: `${pl.name} ha declarado zonas tensionadas en algunos municipios: comprueba el del inmueble en el buscador del Ministerio de Vivienda.` }
      : { label: "Zona de mercado residencial tensionado", value: "No", source: "MIVAU · zonas de mercado residencial tensionado", note: `${pl.name} no había declarado ninguna zona tensionada en la última relación publicada (BOE, 2026).` });
  }
  if (pvpc) m.push({ label: "Precio de la electricidad (PVPC)", value: `${pvpc.eurKwh.toFixed(3).replace(".", ",")} €/kWh`, source: "Red Eléctrica · ESIOS", note: `Media del término de energía ${pvpc.from} a ${pvpc.to}, sin potencia ni impuestos.` });
  return { metrics: m, eurPerKwh: pvpc?.eurKwh };
}

/* ------------------------------ Enlaces oficiales ------------------------------ */

export function officialLinks(p: { parcelRef: string; ref: string }, pl: Pick<Place, "cat" | "bcn"> = { cat: true, bcn: true }): Link[] {
  const rc = p.ref.length >= 14 ? p.ref : p.parcelRef;
  const only = (on: boolean, l: Link) => (on ? [l] : []);
  return [
    { label: "Ficha del inmueble en la Sede del Catastro", url: `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCListaBienes.aspx?rc1=${rc.slice(0, 7)}&rc2=${rc.slice(7, 14)}`, note: "Consulta descriptiva y gráfica, gratuita." },
    { label: "Valor de referencia (base mínima del ITP)", url: "https://www1.sedecatastro.gob.es/Accesos/SECAccvr.aspx", note: "Requiere identificarse. Si supera el precio, el ITP se calcula sobre él." },
    { label: "Nota simple del Registro de la Propiedad", url: "https://www.registradores.org/", note: "Titular, cargas e hipotecas. Unos 10 €." },
    ...only(pl.bcn, { label: "Información urbanística de Barcelona", url: "https://ajuntament.barcelona.cat/informaciourbanistica/cerca/ca/", note: "Planes en tramitación y fichas de planeamiento." }),
    ...only(pl.cat, { label: "Registro de Planeamiento Urbanístico de Cataluña", url: "https://dtes.gencat.cat/rpucportal/AppJava/cercaExpedient.do?reqCode=load", note: "Expedientes aprobados por la Generalitat." }),
    ...only(pl.cat, { label: "Mapa Urbanístico de Cataluña", url: "http://dtes.gencat.cat/muc-visor/AppJava/home.do", note: "Planeamiento vigente sintetizado." }),
    ...only(pl.cat, { label: "Índice de referencia del alquiler", url: "https://agenciahabitatge.gencat.cat/indexdelloguer/", note: "Precio de referencia por dirección y superficie." }),
    ...only(!pl.cat, { label: "Zonas de mercado residencial tensionado", url: "https://www.mivau.gob.es/vivienda/alquila-bien-es-tu-derecho/serpavi/consultar-zonas-de-mercado-residencial-tensionado", note: "Buscador del Ministerio de Vivienda." }),
    { label: "Sistema estatal de referencia del alquiler (SERPAVI)", url: "https://serpavi.mivau.gob.es/", note: "Índice estatal por sección censal." },
    { label: "Portal Estadístico del Notariado", url: "https://penotariado.com/", note: "Precio medio de compraventas escrituradas por zona." },
    { label: "Instalaciones industriales contaminantes (PRTR)", url: "https://prtr-es.es/", note: "Emisiones declaradas de industrias cercanas." },
  ];
}

/* ------------------------------ Informe completo ------------------------------ */

/**
 * Crea y guarda un informe completo. Las fuentes que fallan quedan como «desconocido», nunca rompen el informe.
 * `unlocked: false` lo guarda como vista previa (particular sin cuenta o sin informes gratis).
 */
export async function createReport(input: ReportInput, userId: string | null, opts: { unlocked?: boolean } = {}) {
  const db = createAdminClient();
  const p = await resolveProperty(input);
  const pl = placeOf(p);
  const { used, run } = tracker();

  const { data: prop, error: propErr } = await db
    .from("properties")
    .upsert({
      ref_catastral: p.ref,
      address: p.address,
      municipality: p.municipality ?? (pl.bcn ? "Barcelona" : null),
      province: p.province ? PROVINCE_NAME[p.province] : pl.bcn ? "Barcelona" : null,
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

  const [zone, cee, inspire] = await Promise.all([
    run("Barrio y distrito", async () => ((await db.rpc("barri_at", { p_lat: p.lat, p_lon: p.lon })).data?.[0] ?? null) as { barri: string; barri_code: string; district: string } | null),
    pl.cat ? run("ICAEN · certificats energètics", () => certificatesForParcel(p.parcelRef)) : Promise.resolve(null),
    run("Catastro INSPIRE", () => getInspireBuilding(p.parcelRef)),
  ]);
  const district = zone?.district ?? null;

  const [edificio, riesgos, futuro, env, mk] = await Promise.all([
    buildingChecks(p, input, run, { cee, inspire }, pl),
    riskChecks(p, run, pl),
    futureEvents(p, district, run, pl),
    environment(p, district, run, pl),
    market(run, { code: zone?.barri_code ?? null, name: zone?.barri ?? null }, pl, { province: p.province ?? (pl.bcn ? "08" : null), municipality: p.municipality ?? (pl.bcn ? "Barcelona" : null) }),
  ]);

  const { data: subs } = await db.from("subsidies").select("title, organ, published, url").order("published", { ascending: false }).limit(6);
  const mine = cee ? pickUnitCertificate(cee, p.unit?.floor ?? input.floor, p.unit?.door ?? input.door) : null;
  const kwh = mine?.primaryKwhM2 ?? undefined;

  const sections: ReportSections = {
    edificio,
    riesgos,
    futuro,
    mercado: mk.metrics,
    entorno: env.checks,
    cerca: env.nearby,
    historia: ORTO_YEARS.map((o) => ({ year: o.year, url: orthoUrl(o.layer, p.lat, p.lon) })),
    consultas: officialLinks(p, pl),
    ayudas: (subs ?? []).map((s) => ({ title: s.title, organ: s.organ, date: s.published, url: s.url })),
    energia: { eurPerKwh: mk.eurPerKwh, kwhPerM2Year: kwh, note: [kwh ? `Consumo del certificado energético del piso: ${kwh} kWh/m²·año.` : null, mk.eurPerKwh ? "Precio de la electricidad: PVPC medio de la última semana." : null].filter(Boolean).join(" ") || undefined },
    zona: { barri: zone?.barri ?? null, district, region: pl.region, municipality: p.municipality ?? (pl.bcn ? "Barcelona" : null) },
    fuentes: used,
  };
  const useful = p.unit?.builtM2 ? Math.round(p.unit.builtM2 * 0.85) : 70;
  if (input.kind === "compra" && input.price) {
    sections.coste = computeCost({ price: input.price, usefulM2: useful, kwhPerM2Year: kwh, eurPerKwh: mk.eurPerKwh });
  }
  const summary = summarize([...edificio, ...riesgos, ...env.checks]);

  const { data: rep, error } = await db
    .from("reports")
    .insert({ property_id: prop.id, user_id: userId, kind: input.kind, status: "ready", input, sections, summary, unlocked_at: opts.unlocked === false ? null : new Date().toISOString() })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: rep.id as string, needsUnit: !p.unit && p.units.length > 1, units: p.units };
}

export function friendlyError(e: unknown): string {
  if (e instanceof SourceError) {
    if (e.source === "geocoder") return "No encontramos esa dirección. Escribe calle, número y municipio (por ejemplo «Calle Mayor 3, Madrid»), o la referencia catastral.";
    if (e.source === "foral") return `El inmueble está en ${e.message.replace(/^\[foral\]\s*/, "")}, que tiene catastro foral propio. Todavía no podemos consultarlo: lo estamos preparando.`;
    if (e.source === "catastro") return `El Catastro no ha devuelto datos para ese inmueble (${e.message.replace(/^\[catastro\]\s*/, "")}).`;
    return "Una fuente pública no responde ahora mismo. Vuelve a intentarlo en unos minutos.";
  }
  return "No hemos podido generar el informe. Vuelve a intentarlo.";
}

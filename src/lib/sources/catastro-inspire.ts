import "server-only";
import { cached, fetchText } from "./http";

/**
 * Catastro INSPIRE (WFS de edificios). Da la huella del edificio, el periodo de construcción,
 * el uso principal, la superficie bruta y las plantas sobre y bajo rasante de cada parte.
 */
const WFS_BU = "https://ovc.catastro.meh.es/INSPIRE/wfsBU.aspx";

export type InspireBuilding = {
  built: string | null;          // fecha de construcción (inicio)
  use: string | null;            // 1_residential, 4_1_office…
  grossM2: number | null;
  dwellings: number | null;
  floorsAbove: number | null;
  floorsBelow: number | null;
};

const tag = (xml: string, name: string) => xml.match(new RegExp(`<${name}[^>]*>([^<]+)</${name}>`))?.[1] ?? null;
const all = (xml: string, name: string) => [...xml.matchAll(new RegExp(`<${name}[^>]*>([^<]+)</${name}>`, "g"))].map((m) => m[1]);

export function parseBuilding(buXml: string, partsXml: string): InspireBuilding {
  const n = (v: string | null) => (v != null && Number.isFinite(Number(v)) ? Number(v) : null);
  const above = all(partsXml, "bu-ext2d:numberOfFloorsAboveGround").map(Number).filter(Number.isFinite);
  const below = all(partsXml, "bu-ext2d:numberOfFloorsBelowGround").map(Number).filter(Number.isFinite);
  return {
    built: tag(buXml, "bu-core2d:beginning")?.slice(0, 10) ?? null,
    use: tag(buXml, "bu-ext2d:currentUse"),
    grossM2: n(tag(buXml, "bu-ext2d:value")),
    dwellings: n(tag(buXml, "bu-ext2d:numberOfDwellings")),
    floorsAbove: above.length ? Math.max(...above) : null,
    floorsBelow: below.length ? Math.max(...below) : null,
  };
}

export async function getInspireBuilding(parcelRef: string): Promise<InspireBuilding> {
  return cached("catastro-inspire", parcelRef, 24 * 30, async () => {
    const q = (stored: string) => `${WFS_BU}?service=wfs&version=2&request=getfeature&STOREDQUERIE_ID=${stored}&refcat=${encodeURIComponent(parcelRef)}&srsname=EPSG::4326`;
    const [bu, parts] = await Promise.all([
      fetchText("catastro-inspire", q("GetBuildingByParcel"), { timeoutMs: 12_000 }),
      fetchText("catastro-inspire", q("GetBuildingPartByParcel"), { timeoutMs: 12_000 }).catch(() => ""),
    ]);
    return parseBuilding(bu, parts);
  });
}

export const USE_LABEL: Record<string, string> = {
  "1_residential": "Residencial",
  "2_agriculture": "Agrario",
  "3_industrial": "Industrial",
  "4_1_office": "Oficinas",
  "4_2_retail": "Comercial",
  "4_3_publicServices": "Servicios públicos",
};

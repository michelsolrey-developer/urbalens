import { describe, expect, it } from "vitest";
import { parseGrayIndex, parseEsriFields, parseGeomediaHtml, parseIcgcRisk, orthoUrl } from "./wms";
import { parseBuilding } from "./catastro-inspire";
import { mapCee, pickUnitCertificate, buildingRatings } from "./cee";
import { averagePcb } from "./pvpc";
import { dailyMean } from "./air";
import { parseWkb, parseGpkgGeometry, toWkt, toMultiPolygonWkt, parseWkt, utmToLonLat } from "./geo";
import { districtFromText, placspToEvent, parsePlacspEntries, boeItems } from "@/lib/ingest/jobs-feeds";
import { osmKind } from "@/lib/ingest/jobs-pois";
import { crossCheck, type DocResult } from "@/lib/ai/documents";
import { aggregateByBarri, equipKind, transportKind } from "@/lib/ingest/jobs-bcn-extra";
import { ringsAround, pickByNumber } from "./catastro";
import { cleanAddress, addressVariants, hasLocality } from "./geocode";

describe("Geocodificador: erratas y direcciones con planta o CP", () => {
  it("limpia la dirección", () => {
    expect(cleanAddress("Carrrer del Taulat 57, Bajo, 08005, Barcelona")).toBe("Carrer del Taulat 57");
    expect(cleanAddress("Carrer de Verdi 34, 3º 1ª")).toBe("Carrer de Verdi 34");
    // Solo se busca fuera de Barcelona si la dirección dice el municipio.
    expect(hasLocality("Calle Mayor 3, Madrid")).toBe(true);
    expect(hasLocality("Calle Mayor 3, 28013")).toBe(true);
    expect(hasLocality("Carrer de Verdi 34")).toBe(false);
    expect(hasLocality("Carrer de Verdi 34, 3º 1ª")).toBe(false);
    expect(hasLocality("Carrer de Verdi 34, Bajos")).toBe(false);
    expect(cleanAddress("Calle Mallorca 401, pral, Barcelona")).toBe("Calle Mallorca 401");
  });
  it("prueba sin el tipo de vía como último recurso", () => {
    expect(addressVariants("Carrrer del Taulat 57, 08005, Barcelona")).toEqual(["Carrrer del Taulat 57, 08005, Barcelona", "Carrer del Taulat 57", "Taulat 57"]);
  });
});

describe("Catastro: parcela cercana al punto del geocodificador", () => {
  it("anillos alrededor a 10 m", () => {
    const pts = ringsAround(41.39, 2.17, [10]);
    expect(pts).toHaveLength(8);
    expect((pts[2].lat - 41.39) * 111_320).toBeCloseTo(10, 1);
  });
  it("elige la parcela con el número buscado", () => {
    const hits = [{ address: "CL SANT RAMON 22 BARCELONA" }, { address: "CL SANT RAMON 25 BARCELONA" }];
    expect(pickByNumber(hits, "25")?.address).toContain("25");
    expect(pickByNumber(hits, "2")).toBeUndefined();
    expect(pickByNumber(hits, null)).toBe(hits[0]);
  });
});

describe("Open Data BCN: equipamientos, transporte y barrios", () => {
  it("clasifica equipamientos por su filtro", () => {
    expect(equipKind("equipament-educacio", "Escoles bressol municipals")).toBe("escuela_infantil");
    expect(equipKind("equipament-educacio", "Escoles d'educació primària")).toBe("escuela");
    expect(equipKind("equipament-sanitat", "Hospitals i clíniques")).toBe("hospital");
    expect(equipKind("equipament-sanitat", "CAP")).toBe("centro_salud");
    expect(equipKind("equipament-mercats-i-centres-comercials", "Mercats municipals")).toBe("mercado");
  });
  it("clasifica estaciones", () => {
    expect(transportKind("Metro i línies urbanes FGC")).toBe("metro");
    expect(transportKind("Ferrocarrils Generalitat (FGC)")).toBe("tren");
    expect(transportKind("Tramvia")).toBe("tranvia");
  });
  it("agrega el último periodo por barrio", () => {
    const rows = [
      { Any: "2022", Codi_Barri: "07", Nom_Barri: "la Dreta de l'Eixample", Import_Euros: "20000" },
      { Any: "2023", Codi_Barri: "07", Nom_Barri: "la Dreta de l'Eixample", Import_Euros: "24000" },
      { Any: "2023", Codi_Barri: "07", Nom_Barri: "la Dreta de l'Eixample", Import_Euros: "26000" },
      { Any: "2023", Codi_Barri: "01", Nom_Barri: "el Raval", Import_Euros: "11000" },
    ];
    const r = aggregateByBarri(rows, /import/i);
    expect(r.period).toBe("2023");
    expect(r.items.find((i) => i.code === "7")?.value).toBe(25000);
    expect(r.items).toHaveLength(2);
  });
});

// Respuestas reales capturadas el 3/11/2026 desde Vercel (cdg1).

describe("SNCZI (GeoServer, ráster)", () => {
  it("valor real", () => {
    expect(parseGrayIndex("GRAY_INDEX = 1.25")).toBe(1.25);
    expect(parseGrayIndex("GRAY_INDEX = 0.0")).toBe(0);
  });
  it("marcadores sin dato (999 también aparece en el cauce del Besòs)", () => {
    expect(parseGrayIndex("Results for FeatureType 'x:FluvialT100_IM':\n----\nGRAY_INDEX = 999.0\n----\n")).toBeNull();
    expect(parseGrayIndex("GRAY_INDEX = -3.4028234663852886E38")).toBeNull();
    expect(parseGrayIndex("GRAY_INDEX = -9999")).toBeNull();
  });
});

describe("AMB (ArcGIS)", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n\r\n<FeatureInfoResponse xmlns="http://www.esri.com/wms">\r\n<FIELDS OBJECTID="54209" Shape="Polygon" CLAU_URB="13a" PLAN="PD*" SINTETIC="R2" DESCRIP="Densificació urbana intensiva" CS="SU"></FIELDS>\r\n<FIELDS OBJECTID="95031" Shape="Polygon" CLAU_URB="5" SINTETIC="SX2" DESCRIP="Sistema Viari"></FIELDS>\r\n</FeatureInfoResponse>`;
  it("lee los atributos de cada elemento", () => {
    const f = parseEsriFields(xml);
    expect(f).toHaveLength(2);
    expect(f[0]).toMatchObject({ CLAU_URB: "13a", DESCRIP: "Densificació urbana intensiva" });
    expect(f[1].SINTETIC).toBe("SX2");
  });
  it("respuesta vacía", () => {
    expect(parseEsriFields(`<FeatureInfoResponse xmlns="http://www.esri.com/wms"></FeatureInfoResponse>`)).toEqual([]);
  });
});

describe("Ajuntament (GeoMedia HTML)", () => {
  const html = `<TABLE class="mainTb"><TR><TD> Polígon</TD></TR><TR><TD><TABLE>
    <TR><TD class="featureTh"> ID </TD><TD> </TD><TD class="featureTd"> 201069 </TD></TR>
    <TR><TD class="featureTh"> CLAU </TD><TD> </TD><TD class="featureTd"> vial </TD></TR>
    <TR><TD class="featureTh"> ID </TD><TD> </TD><TD class="featureTd"> 200431 </TD></TR>
    <TR><TD class="featureTh"> CLAU </TD><TD> </TD><TD class="featureTd"> 13a </TD></TR>
  </TABLE></TD></TR></TABLE>`;
  it("separa elementos por ID", () => {
    expect(parseGeomediaHtml(html)).toEqual([{ ID: "201069", CLAU: "vial" }, { ID: "200431", CLAU: "13a" }]);
  });
});

describe("ICGC riesgos geológicos", () => {
  it("lee código y descripción", () => {
    expect(parseIcgcRisk("@G6MP_PA OBJECTID;Shape;TXT;Codi tipus;Descripcio;Fenomen; 30853;Polygon; ;NO_OBS;Perillositat no observada; ; ; ; ; ")).toEqual({ code: "NO_OBS", description: "Perillositat no observada" });
  });
});

describe("ICGC ortofotos", () => {
  it("genera un GetMap 4:3 centrado", () => {
    const u = new URL(orthoUrl("ortofoto_color_vigent", 41.39, 2.17));
    expect(u.searchParams.get("LAYERS")).toBe("ortofoto_color_vigent");
    const [a, b, c, d] = u.searchParams.get("BBOX")!.split(",").map(Number);
    expect((a + c) / 2).toBeCloseTo(41.39, 6);
    expect((b + d) / 2).toBeCloseTo(2.17, 6);
  });
});

describe("Catastro INSPIRE", () => {
  it("edificio y plantas", () => {
    const bu = `<bu-core2d:beginning>1960-01-01T00:00:00</bu-core2d:beginning><bu-ext2d:currentUse>1_residential</bu-ext2d:currentUse><bu-ext2d:numberOfDwellings>1</bu-ext2d:numberOfDwellings><bu-ext2d:value uom="m2">1186</bu-ext2d:value>`;
    const parts = `<bu-ext2d:numberOfFloorsAboveGround>0</bu-ext2d:numberOfFloorsAboveGround><bu-ext2d:numberOfFloorsBelowGround>0</bu-ext2d:numberOfFloorsBelowGround><bu-ext2d:numberOfFloorsAboveGround>6</bu-ext2d:numberOfFloorsAboveGround><bu-ext2d:numberOfFloorsAboveGround>5</bu-ext2d:numberOfFloorsAboveGround>`;
    expect(parseBuilding(bu, parts)).toEqual({ built: "1960-01-01", use: "1_residential", grossM2: 1186, dwellings: 1, floorsAbove: 6, floorsBelow: 0 });
  });
});

describe("Certificados energéticos (ICAEN)", () => {
  const rows = [
    { pis: "PRAL", porta: "2", qualificaci_de_consum_d: "E", energia_prim_ria_no_renovable: "132.67", consum_d_energia_final: "95.18", cost_anual_aproximat_d_energia: "4.22", metres_cadastre: "116", data_entrada: "2026-10-01T00:00:00.000", rehabilitacio_energetica: "NO" },
    { pis: "1", porta: "1", qualificaci_de_consum_d: "E", energia_prim_ria_no_renovable: "139.29", data_entrada: "2026-09-01T00:00:00.000" },
    { pis: "01", porta: "1", qualificaci_de_consum_d: "G", data_entrada: "2015-01-01T00:00:00.000" },
  ].map(mapCee);
  it("mapea los campos", () => {
    expect(rows[0]).toMatchObject({ floor: "PRAL", rating: "E", primaryKwhM2: 132.67, costEurM2: 4.22, m2: 116, date: "2026-10-01", rehab: false });
  });
  it("encuentra el certificado del piso con plantas en distinto formato", () => {
    expect(pickUnitCertificate(rows, "01", "01")?.primaryKwhM2).toBe(139.29);
    expect(pickUnitCertificate(rows, "PR", "2")?.rating).toBe("E");
  });
  it("reparto usa el más reciente por piso", () => {
    expect(buildingRatings(rows)).toEqual({ E: 2 });
  });
});

describe("PVPC (ESIOS)", () => {
  it("media en €/kWh", () => {
    expect(averagePcb({ PVPC: [{ PCB: "274,95" }, { PCB: "278,08" }] })).toBeCloseTo(0.2765, 4);
    expect(averagePcb({})).toBeNull();
  });
});

describe("Calidad del aire (XVPCA)", () => {
  it("media diaria con al menos 12 horas", () => {
    const r: Record<string, string> = {};
    for (let h = 1; h <= 24; h++) r[`h${String(h).padStart(2, "0")}`] = "20";
    expect(dailyMean(r)).toBe(20);
    expect(dailyMean({ h01: "10" })).toBeNull();
  });
});

describe("Geometría (GeoPackage / WKB / WKT)", () => {
  const point = () => {
    const b = new Uint8Array(21); const dv = new DataView(b.buffer);
    dv.setUint8(0, 1); dv.setUint32(1, 1, true); dv.setFloat64(5, 430670, true); dv.setFloat64(13, 4582350, true);
    return b;
  };
  it("WKB punto", () => {
    expect(parseWkb(point()).geom).toEqual({ type: "Point", coords: [430670, 4582350] });
  });
  it("GeoPackage con cabecera y sin sobre", () => {
    const gp = new Uint8Array([0x47, 0x50, 0, 0x01, 0, 0, 0, 0, ...point()]);
    expect(parseGpkgGeometry(gp)?.type).toBe("Point");
  });
  it("WKT en grados desde UTM", () => {
    const wkt = toWkt({ type: "Point", coords: [430670, 4582350] }, utmToLonLat);
    const [lon, lat] = wkt.slice(6, -1).split(" ").map(Number);
    expect(lat).toBeCloseTo(41.387, 2);
    expect(lon).toBeCloseTo(2.17, 2);
  });
  it("polígono como multipolígono", () => {
    expect(toMultiPolygonWkt({ type: "Polygon", coords: [[[0, 0], [1, 0], [1, 1], [0, 0]]] })).toBe("MULTIPOLYGON(((0 0,1 0,1 1,0 0)))");
  });
  it("lee WKT", () => {
    expect(parseWkt("POINT (2.1 41.3)")).toEqual({ type: "Point", coords: [2.1, 41.3] });
    expect(parseWkt("POLYGON ((0 0, 1 0, 1 1, 0 0))")?.type).toBe("Polygon");
  });
});

describe("Contratación y boletines", () => {
  it("distrito desde el objeto del contrato", () => {
    expect(districtFromText("0605-Districte de Sarrià - Sant Gervasi-Restauració pilars")).toBe("Sarrià-Sant Gervasi");
    expect(districtFromText("0608-Districte de Nou Barris-TRASLLAT DEL MONUMENT")).toBe("Nou Barris");
    expect(districtFromText("Obres de manteniment general")).toBeNull();
  });

  const entry = (city: string, nuts: string, type: string, title: string) => `<feed xmlns="http://www.w3.org/2005/Atom"><link href="https://x/next.atom" rel="next"/><entry><id>https://contrataciondelestado.es/sindicacion/licitacionesPerfilContratante/19688067</id><link href="https://contrataciondelestado.es/wps/poc?uri=deeplink:detalle_licitacion&amp;idEvl=Z"/><title>${title}</title><updated>2026-11-02T18:56:16.459+01:00</updated><cac-place-ext:ContractFolderStatus><cbc-place-ext:ContractFolderStatusCode languageID="es">PUB</cbc-place-ext:ContractFolderStatusCode><cac-place-ext:LocatedContractingParty><cac:Party><cac:PartyName><cbc:Name>Adif</cbc:Name></cac:PartyName><cac:PostalAddress><cbc:CityName>${city}</cbc:CityName></cac:PostalAddress></cac:Party></cac-place-ext:LocatedContractingParty><cac:ProcurementProject><cbc:TypeCode listURI="x">${type}</cbc:TypeCode><cac:BudgetAmount><cbc:TaxExclusiveAmount currencyID="EUR">2500000</cbc:TaxExclusiveAmount></cac:BudgetAmount><cac:RealizedLocation><cbc:CountrySubentityCode listURI="x">${nuts}</cbc:CountrySubentityCode></cac:RealizedLocation></cac:ProcurementProject></cac-place-ext:ContractFolderStatus></entry></feed>`;

  it("PLACSP: obra en Barcelona", () => {
    const { entries, next } = parsePlacspEntries(entry("Barcelona", "ES511", "3", "Renovación de vía en Sant Andreu"));
    expect(next).toBe("https://x/next.atom");
    expect(placspToEvent(entries[0])).toMatchObject({ id: "placsp:19688067", district: "Sant Andreu", scope: "distrito", amount_eur: 2500000, status: "En plazo" });
  });
  it("PLACSP: descarta servicios y otras provincias", () => {
    expect(placspToEvent(parsePlacspEntries(entry("Barcelona", "ES511", "2", "Limpieza")).entries[0])).toBeNull();
    expect(placspToEvent(parsePlacspEntries(entry("Xirivella", "ES523", "3", "Obras")).entries[0])).toBeNull();
  });
  it("BOE: recorre el sumario", () => {
    const json = { data: { sumario: { diario: [{ seccion: [{ departamento: { epigrafe: [{ item: { identificador: "BOE-A-2026-1", titulo: "Plan especial en Barcelona" } }] } }] }] } } };
    expect(boeItems(json).map((i) => i.identificador)).toEqual(["BOE-A-2026-1"]);
  });
});

describe("OpenStreetMap", () => {
  it("clasifica etiquetas", () => {
    expect(osmKind({ station: "subway" })).toBe("metro");
    expect(osmKind({ railway: "station" })).toBe("tren");
    expect(osmKind({ amenity: "school" })).toBe("escuela");
    expect(osmKind({ healthcare: "centre" })).toBe("centro_salud");
    expect(osmKind({ amenity: "bench" })).toBeNull();
  });
});

describe("Lector de documentos: cruces", () => {
  const doc = (kind: DocResult["kind"], datos: Record<string, unknown>): DocResult => ({ kind, datos, resumen: "", campos: [], alertas: [], preguntas_vendedor: [] });
  it("referencia catastral distinta", () => {
    const c = crossCheck(doc("ibi", { referencia_catastral: "1111111DF1111A0001AA" }), { ref: "0427610DF3802G0001MJ" });
    expect(c[0].level).toBe("red");
  });
  it("nota simple con embargo", () => {
    expect(crossCheck(doc("nota_simple", { cargas: [{ tipo: "Embargo" }] }), {}).some((c) => c.level === "red")).toBe(true);
  });
  it("cédula caducada y m² del anuncio", () => {
    const c = crossCheck(doc("cedula", { vigencia_hasta: "2020-01-01", superficie_util_m2: 60 }), { advertisedM2: 80 }, new Date("2026-11-03"));
    expect(c.map((x) => x.level)).toEqual(["red", "amber"]);
  });
  it("ITE desfavorable", () => {
    expect(crossCheck(doc("ite", { resultado: "desfavorable" }), {})[0].level).toBe("red");
  });
});

import { decodeText } from "./bcn-opendata";
import { mapWork, rowPoint } from "@/lib/ingest/jobs-bcn-extra";

describe("Open Data BCN: codificación y obras", () => {
  it("UTF-16 con BOM (equipamientos)", () => {
    const s = "register_id,name\n1,Escola";
    const b = new Uint8Array(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe;
    for (let i = 0; i < s.length; i++) b[2 + i * 2] = s.charCodeAt(i);
    expect(decodeText(b).replace(/^﻿/, "")).toBe(s);
  });
  it("Latin-1 si no es UTF-8 válido", () => {
    expect(decodeText(new Uint8Array([0x47, 0xf2, 0x74, 0x69, 0x63]))).toBe("Gòtic");
  });
  it("obra con geometría WKT", () => {
    const r = { codi: "X1", titol: "Reurbanització del carrer", estat: "En execució", data_inici: "2026-03-01", geometria_wgs84: "LINESTRING (2.16 41.39, 2.18 41.39)" };
    expect(rowPoint(r)).toEqual({ lat: 41.39, lon: 2.17 });
    expect(mapWork(r, 0)).toMatchObject({ id: "bcn-obra:X1", event_date: "2026-03-01", status: "En execució" });
  });
});

import { parseNormals } from "./aemet";
describe("AEMET normales", () => {
  it("detecta los campos por patrón y conserva sus nombres", () => {
    const rows = [{ mes: "1", t_min_md: "8,9" }, { mes: "8", t_max_md: "29,1" }, { mes: "13", t_med_md: "16,8", p_mes_md: "588", inso_md: "2524" }];
    expect(parseNormals("0201D", rows)).toMatchObject({ tempAvg: 16.8, tempMaxSummer: 29.1, tempMinWinter: 8.9, rainMm: 588, sunHours: 2524, fields: ["mes", "t_med_md", "p_mes_md", "inso_md"] });
  });
  it("sin campos reconocibles devuelve nulos", () => {
    expect(parseNormals("x", [{ mes: "13", foo: "1" }]).tempAvg).toBeNull();
  });
});

describe("AEMET: estación más cercana", () => {
  it("coordenadas en grados, minutos y segundos", async () => {
    const { parseDms } = await import("./aemet");
    expect(parseDms("412342N")).toBeCloseTo(41.395, 3);
    expect(parseDms("034041W")).toBeCloseTo(-3.678, 3);
    expect(parseDms("x")).toBeNull();
  });
  it("solo estaciones principales, por distancia", async () => {
    const { parseStations, nearestStations } = await import("./aemet");
    const list = parseStations([
      { indicativo: "0201D", nombre: "BARCELONA", latitud: "412327N", longitud: "021000E", indsinop: "08181" },
      { indicativo: "0200E", nombre: "BARCELONA, FABRA", latitud: "412507N", longitud: "020727E", indsinop: "" },
      { indicativo: "3195", nombre: "MADRID, RETIRO", latitud: "402443N", longitud: "034041W", indsinop: "08222" },
    ]);
    expect(nearestStations(list, 41.4, 2.15).map((s) => s.id)).toEqual(["0201D"]);
    expect(nearestStations(list, 40.42, -3.7).map((s) => s.id)).toEqual(["3195"]);
    expect(nearestStations(list, 37.39, -5.98)).toEqual([]); // Sevilla: ninguna a menos de 60 km en la lista
  });
});

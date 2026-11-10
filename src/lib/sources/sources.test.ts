import { describe, expect, it } from "vitest";
import { parseDnp, parseRcCoor, parseCpmrc, pickUnit, RC_REGEX, normalizeRc } from "./catastro";
import { splitFloorDoor } from "./geocode";
import { utm31ToWgs84 } from "./utm";
import { rowLatLon, mapTouristFlat, mapPremise, normFloor } from "./bcn-opendata";

// Respuestas con la forma documentada por el Catastro (datos inventados)
const DNP_ONE = `<?xml version="1.0" encoding="utf-8"?>
<consulta_dnp xmlns="http://www.catastro.meh.es/"><control><cudnp>1</cudnp><cucons>1</cucons></control>
<bico><bi><idbi><cn>UR</cn><rc><pc1>0000000</pc1><pc2>DF0000A</pc2><car>0003</car><cc1>X</cc1><cc2>X</cc2></rc></idbi>
<dt><loine><cp>08</cp><cm>900</cm></loine><locs><lous><lourb><dir><tv>CL</tv><nv>VERDI</nv><pnp>34</pnp></dir><loint><es>1</es><pt>03</pt><pu>01</pu></loint></lourb></lous></locs></dt>
<ldt>CL VERDI 34 Es:1 Pl:03 Pt:01 08012 BARCELONA (BARCELONA)</ldt>
<debi><luso>Residencial</luso><sfc>68</sfc><cpt>8,30</cpt><ant>1928</ant></debi></bi></bico></consulta_dnp>`;

const DNP_LIST = `<?xml version="1.0" encoding="utf-8"?>
<consulta_dnp xmlns="http://www.catastro.meh.es/"><control><cudnp>2</cudnp></control><lrcdnp>
<rcdnp><rc><pc1>0000000</pc1><pc2>DF0000A</pc2><car>0001</car><cc1>X</cc1><cc2>X</cc2></rc><dt><locs><lous><lourb><loint><pt>00</pt><pu>01</pu></loint></lourb></lous></locs></dt><debi><luso>Comercial</luso><sfc>90</sfc><ant>1928</ant></debi></rcdnp>
<rcdnp><rc><pc1>0000000</pc1><pc2>DF0000A</pc2><car>0003</car><cc1>X</cc1><cc2>X</cc2></rc><dt><locs><lous><lourb><loint><pt>03</pt><pu>01</pu></loint></lourb></lous></locs></dt><debi><luso>Residencial</luso><sfc>68</sfc><ant>1928</ant></debi></rcdnp>
</lrcdnp></consulta_dnp>`;

const DNP_ERR = `<consulta_dnp><control><cuerr>1</cuerr></control><lerr><err><cod>12</cod><des>LA REFERENCIA CATASTRAL NO EXISTE</des></err></lerr></consulta_dnp>`;

describe("Catastro", () => {
  it("un inmueble", () => {
    const p = parseDnp(DNP_ONE);
    expect(p.parcelRef).toBe("0000000DF0000A");
    expect(p.units[0]).toMatchObject({ ref: "0000000DF0000A0003XX", floor: "03", door: "01", use: "Residencial", builtM2: 68, yearBuilt: 1928 });
    expect(p.province).toBe("08");
  });
  it("lista de inmuebles y elección por planta/puerta", () => {
    const p = parseDnp(DNP_LIST);
    expect(p.units).toHaveLength(2);
    expect(p.province ?? null).toBeNull(); // la lista no trae la provincia: se pide al primer inmueble
    expect(pickUnit(p.units, "3", "1")?.ref).toBe("0000000DF0000A0003XX");
    expect(pickUnit(p.units)?.ref).toBe("0000000DF0000A0003XX"); // único residencial
  });
  it("error del Catastro", () => {
    expect(() => parseDnp(DNP_ERR)).toThrow(/NO EXISTE/);
  });
  it("coordenadas → parcela y referencia → coordenadas", () => {
    expect(parseRcCoor(`<consulta_coordenadas><coordenadas><coord><pc><pc1>0000000</pc1><pc2>DF0000A</pc2></pc><ldt>CL VERDI 34</ldt></coord></coordenadas></consulta_coordenadas>`)).toEqual({ parcelRef: "0000000DF0000A", address: "CL VERDI 34" });
    expect(parseCpmrc(`<consulta_coordenadas><coordenadas><coord><geo><xcen>2.1567</xcen><ycen>41.4036</ycen><srs>EPSG:4326</srs></geo></coord></coordenadas></consulta_coordenadas>`)).toEqual({ lat: 41.4036, lon: 2.1567 });
  });
  it("reconoce referencias catastrales", () => {
    expect(RC_REGEX.test(normalizeRc("0000000 DF0000A 0003XX"))).toBe(true);
    expect(RC_REGEX.test(normalizeRc("Carrer de Verdi 34"))).toBe(false);
  });
});

describe("Dirección", () => {
  it("separa planta y puerta", () => {
    expect(splitFloorDoor("Carrer de Verdi 34, 3º 1ª")).toEqual({ street: "Carrer de Verdi 34", floor: "03", door: "01" });
    expect(splitFloorDoor("Carrer de Blai 22, bajos")).toEqual({ street: "Carrer de Blai 22", floor: "00", door: undefined });
    expect(splitFloorDoor("Carrer de Verdi 34")).toEqual({ street: "Carrer de Verdi 34" });
  });
});

describe("Coordenadas", () => {
  it("UTM 31N → WGS84 (plaza de Catalunya)", () => {
    const { lat, lon } = utm31ToWgs84(430_670, 4_582_350);
    expect(lat).toBeCloseTo(41.387, 2);
    expect(lon).toBeCloseTo(2.17, 2);
  });
  it("detecta columnas de coordenadas", () => {
    expect(rowLatLon({ LATITUD: "41.40", LONGITUD: "2.15" })).toEqual({ lat: 41.4, lon: 2.15 });
    expect(rowLatLon({ UTM_X: "430670", UTM_Y: "4582350" })?.lat).toBeCloseTo(41.387, 2);
  });
});

describe("Open Data BCN (columnas reales)", () => {
  it("piso turístico: dirección, planta y puerta", () => {
    const row = { N_EXPEDIENT: "01-2009-0354", TIPUS_CARRER: "Carrer", CARRER: "SANT JOSEP ORIOL", NUM1: "19", LLETRA1: "", NUM2: "", LLETRA2: "", PIS: "01", PORTA: "1", LATITUD_Y: "41.3784454355655", LONGITUD_X: "2.17017206787341" };
    expect(mapTouristFlat(row, 0)).toMatchObject({ id: "01-2009-0354", address: "Carrer Sant Josep Oriol 19", floor: "01", door: "1", lat: 41.3784454355655 });
    expect(mapTouristFlat({ ...row, NUM2: "23", LLETRA1: "B" }, 0)?.address).toBe("Carrer Sant Josep Oriol 19B-23");
  });
  it("local: parcela catastral, ocio nocturno y vacíos", () => {
    const row = { ID_Global: "abc", Nom_Activitat: "Bars especials amb actuació / Bars musicals / Discoteques /PUB", Nom_Sector_Activitat: "Serveis", Codi_Principal_Activitat: "1", SN_Oci_Nocturn: "Si", Referencia_Cadastral: "8206307DF2880E", Latitud: "41.37", Longitud: "2.14" };
    expect(mapPremise(row, 0)).toMatchObject({ id: "abc", parcel_ref: "8206307DF2880E", nightlife: true, vacant: false, activity_group: "Serveis" });
    expect(mapPremise({ ...row, Codi_Principal_Activitat: "0", SN_Oci_Nocturn: "No", Referencia_Cadastral: "" }, 0)).toMatchObject({ parcel_ref: null, nightlife: false, vacant: true });
  });
  it("normaliza plantas", () => {
    expect(normFloor("01")).toBe(normFloor("1"));
    expect(normFloor("PRAL")).toBe("PR");
    expect(normFloor("BJ")).toBe("BJ");
    expect(normFloor(null)).toBe("");
  });
});

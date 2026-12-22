/* Datos de prueba ficticios: edificios, sus unidades, habitaciones y contratos; y fincas del Catastro sin red. */
const now = Date.now();
const ago = (d: number) => new Date(now - d * 86400000).toISOString();
const ahead = (d: number) => new Date(now + d * 86400000).toISOString();
const AG = "ag1";
const U = (p: string, i: number | string) => `${p}-0000-4000-8000-${String(i).padStart(12, "0")}`;
const ym = (back: number) => { const d = new Date(now); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - back); return d.toISOString().slice(0, 10); };
type A = Record<string, unknown>;

export const CL1 = U("c1e00000", 1), CL2 = U("c1e00000", 2), CL3 = U("c1e00000", 3);
export const B1 = U("b1d00000", 1), B2 = U("b1d00000", 2), B3 = U("b1d00000", 3);
const V = "Carrer de Verdi 48";
const VERDI = "0928814DF2802G";

const building = (id: string, o: A): A => ({ id, agency_id: AG, address: null, parcel_ref: null, province: "08", year_built: null, units_in_parcel: null, admin_name: null, admin_phone: null, admin_email: null, ite_last: null, ite_result: null, ite_next: null, notes: null, client_id: null, created_by: "u1", created_at: ago(30), updated_at: ago(2), ...o });
const agency_buildings = [
  building(B1, { client_id: CL1, name: V, address: `${V}, Barcelona`, parcel_ref: VERDI, year_built: 1928, units_in_parcel: 10, admin_name: "Gestió Verdi SL · Jordi Puig", admin_phone: "93 210 44 10", admin_email: "jordi@example.com", ite_last: "2021-03-15", ite_result: "favorable" }),
  building(B2, { name: "Carrer del Torrent de l'Olla 112", address: "Carrer del Torrent de l'Olla 112, Barcelona", parcel_ref: "0941207DF2804A", year_built: 1958, units_in_parcel: 14, ite_next: ahead(60).slice(0, 10), ite_last: "2016-02-01", ite_result: "condicionada" }),
  building(B3, { name: "Carrer de la Diputació 212", address: "Carrer de la Diputació 212, Barcelona", parcel_ref: "0725103DF2802E", year_built: 1912, units_in_parcel: 12, ite_last: "2014-05-10", ite_result: "favorable" }),
];

const unit = (i: number, o: A): A => ({
  id: U("eeeeeeee", i), agency_id: AG, external_ref: null, title: null, address: `${V}, Barcelona`, ref_catastral: `${VERDI}${String(i).padStart(4, "0")}AB`, floor: null, door: null,
  operation: "alquiler", price: null, m2: 70, report_status: "listo", alert_level: "green", alerts: [], created_at: ago(30), updated_at: ago(3), property_type: "piso", bedrooms: null, bathrooms: null,
  market_status: "disponible", publish_portals: false, portals: [], listing: null, agent_id: "u1", property_id: null, report_id: null, building_id: B1, parent_id: null, client_id: o.building_id && o.building_id !== B1 ? null : CL1, ...o,
});
const FLAT = U("eeeeeeee", 3);
export const buildingAssets = [
  unit(1, { title: `${V} · Bajos 1`, floor: "BJ", door: "1", property_type: "local", m2: 86, price: 2100 }),
  unit(2, { title: `${V} · Bajos 2`, floor: "BJ", door: "2", property_type: "local", m2: 54, price: 1400 }),
  unit(3, { title: `${V} · 1.º 1.ª`, floor: "01", door: "01", m2: 72 }),
  unit(31, { title: `${V} · 1.º 1.ª · Habitación 1`, floor: "01", door: "01", m2: 14, price: 450, property_type: "habitacion", parent_id: FLAT, ref_catastral: null }),
  unit(32, { title: `${V} · 1.º 1.ª · Habitación 2`, floor: "01", door: "01", m2: 11, price: 400, property_type: "habitacion", parent_id: FLAT, ref_catastral: null }),
  unit(33, { title: `${V} · 1.º 1.ª · Habitación 3`, floor: "01", door: "01", m2: 9, price: 360, property_type: "habitacion", parent_id: FLAT, ref_catastral: null, publish_portals: true, portals: ["fotocasa"] }),
  unit(4, { title: `${V} · 1.º 2.ª`, floor: "01", door: "02", m2: 68 }),
  unit(5, { title: `${V} · 2.º 1.ª`, floor: "02", door: "01", m2: 72 }),
  unit(6, { title: `${V} · Ático`, floor: "AT", property_type: "atico", m2: 95, operation: "venta", price: 520000 }),
  unit(7, { title: `${V} · Sótano 1 · 1`, floor: "-1", door: "1", property_type: "garaje", m2: 12 }),
  unit(40, { title: "Carrer de la Diputació 212 · 3.º 2.ª", address: "Carrer de la Diputació 212, Barcelona", ref_catastral: "0725103DF2802E0009PQ", floor: "03", door: "02", m2: 110, building_id: B3, price: 1650, publish_portals: true, client_id: CL2 }),
  unit(41, { title: "Carrer de la Diputació 212 · Bajos", address: "Carrer de la Diputació 212, Barcelona", ref_catastral: "0725103DF2802E0001ZX", floor: "BJ", property_type: "local", m2: 140, building_id: B3, operation: "venta", price: 690000, client_id: CL2 }),
];

const tenant = (i: number, name: string) => ({ id: U("cccccccc", 20 + i), full_name: name, email: null, phone: null });
const K = (i: number) => `abcd0000-0000-4000-8000-0000000001${String(i).padStart(2, "0")}`;
const LEASES: [number, number, string, number][] = [[1, 1, "Forn Gràcia SL", 2100], [2, 31, "Lucía Ferrer", 450], [3, 32, "Tomás Rey", 400], [4, 4, "Marta Vidal", 1180], [5, 5, "Pau Soler", 1350], [6, 7, "Pau Soler", 110]];
const contract = ([i, a, , rent]: (typeof LEASES)[number]): A => {
  const asset = buildingAssets.find((x) => x.id === U("eeeeeeee", a)) as A;
  return { id: K(i), agency_id: AG, asset_id: asset.id, kind: "alquiler", status: "firmado", start_date: ym(8 + i), end_date: null, monthly_rent: rent, data: { inicio: ym(8 + i), duracion_anos: 5, renta_mensual: rent, dia_pago: 5, fianza_meses: 1 }, created_at: ago(200 + i), agency_assets: { id: asset.id, title: asset.title, address: asset.address } };
};
export const buildingRentFx = {
  agency_contracts: LEASES.map(contract),
  agency_rent_payments: LEASES.flatMap(([i, a, , rent]) => [0, 1].map((back) => ({ agency_id: AG, contract_id: K(i), asset_id: U("eeeeeeee", a), period: ym(back), amount_due: rent, amount_paid: rent, paid_at: ym(back).slice(0, 8) + "04", note: null }))),
  agency_asset_contacts: LEASES.map(([i, a, name]) => ({ agency_id: AG, asset_id: U("eeeeeeee", a), contact_id: U("cccccccc", 20 + i), role: "inquilino", agency_contacts: tenant(i, name) })),
  agency_incidents: [{ id: "inc-b1", agency_id: AG, asset_id: U("eeeeeeee", 5), contract_id: K(5), title: "Humedad en el techo del baño", description: null, reported_by: "inquilino", urgency: "normal", status: "abierta", supplier: null, cost_estimate: null, cost_final: null, payer: null, owner_decision: null, created_at: ago(4), updated_at: ago(1), resolved_at: null }],
};
export const buildingFx = { agency_buildings };

/* ------------------------------ Catastro sin red ------------------------------ */

type FxUnit = { ref: string; staircase?: string; floor?: string; door?: string; use?: string; builtM2?: number; yearBuilt?: number; address?: string | null };
const parcel = (rc: string, raw: string, year: number, rows: [string, string, string, number, string?][]) => ({
  parcelRef: rc, raw, province: "08",
  units: rows.map(([floor, door, use, m2, suffix], k): FxUnit => ({ ref: `${rc}${String(k + 1).padStart(4, "0")}${suffix ?? "AB"}`, floor, door, use, builtM2: m2, yearBuilt: year })),
});
const PARCELS = [
  { match: /0928814DF2802G|verdi\s*,?\s*48/i, p: parcel(VERDI, "CL VERDI 48 08012 BARCELONA (BARCELONA)", 1928, [
    ["BJ", "1", "Comercial", 86], ["BJ", "2", "Comercial", 54], ["01", "01", "Residencial", 72], ["01", "02", "Residencial", 68], ["02", "01", "Residencial", 72],
    ["AT", "", "Residencial", 95], ["-1", "1", "Almacén-Estacionamiento", 12], ["02", "02", "Residencial", 68], ["-1", "2", "Almacén-Estacionamiento", 12], ["-1", "3", "Almacén-Estacionamiento", 5],
  ]) },
  { match: /1236805DF3813E|sant\s+joan\s*,?\s*58/i, p: parcel("1236805DF3813E", "PS SANT JOAN 58 08009 BARCELONA (BARCELONA)", 1962, [
    ["BJ", "1", "Comercial", 120], ["EN", "1", "Oficinas", 85], ["01", "1", "Residencial", 98], ["01", "2", "Residencial", 96], ["02", "1", "Residencial", 98], ["02", "2", "Residencial", 96],
    ["03", "1", "Residencial", 102, "LM"], ["03", "2", "Residencial", 96], ["AT", "1", "Residencial", 80], ["-1", "1", "Almacén-Estacionamiento", 11],
  ]) },
];

export function fixtureParcel(query: string) {
  return PARCELS.find((x) => x.match.test(query.replace(/\s+/g, " ")))?.p ?? null;
}

/* Clientes propietarios: una sociedad con un edificio y pisos sueltos, y dos personas. */
const client = (id: string, o: A): A => ({ id, agency_id: AG, kind: "persona", name: "", tax_id: null, contact_id: null, email: null, phone: null, fee_type: "ninguno", fee_value: null, notes: null, created_by: "u1", created_at: ago(40), updated_at: ago(3), ...o });
const prev = ym(1), prev2 = ym(2);
const REP = (p: string, paid: number, due: number) => ({ period: p, units: 12, rented: 9, due, paid, owed: Math.max(0, due - paid), fee: Math.round(paid * 0.08 * 100) / 100, feeText: "8 % de lo cobrado", lines: [], opened: [{ where: "Carrer de Verdi 48 · 1.º 2.ª", title: "Humedad en el baño", status: "abierta", cost: 380 }], resolved: [], pendingApproval: 1, nextDates: [] });
const DRAFT = "Hola:\n\nEste mes hemos cobrado 7.842,50 € de 9.120 € en tus 12 unidades. Queda pendiente Torrent de l'Olla 112: 1277,50 €; ya le hemos enviado el primer recordatorio.\n\nIncidencias: humedad en el baño del 1.º 2.ª de Verdi 48, con un presupuesto de 380 € que espera tu visto bueno en el portal.\n\nHonorarios del mes: 627,40 € + IVA.\n\nUn saludo,\nFinques Gràcia";
export const clientFx = {
  agency_clients: [
    client(CL1, { kind: "sociedad", name: "Inversiones Verdi SL", tax_id: "B65432106", contact_id: U("cccccccc", 2), email: "administracion@example.com", phone: "93 210 55 00", fee_type: "pct", fee_value: 8, notes: "Quiere el informe antes del día 5. Aprueba presupuestos de hasta 300 € sin consultar." }),
    client(CL2, { name: "Jordi Sala Ferrer", tax_id: "47123456K", email: "jordi.sala@example.com", phone: "600 123 456", fee_type: "fija", fee_value: 50 }),
    client(CL3, { name: "Núria Puig Vidal", tax_id: "38291044T", email: "nuria.puig@example.com" }),
  ],
  agency_client_reports: [
    { id: U("c1e0e000", 1), agency_id: AG, client_id: CL1, period: prev, data: REP(prev, 7842.5, 9120), draft: DRAFT, status: "borrador", approved_by: null, sent_at: null, sent_via: null, updated_at: ago(1), created_at: ago(1) },
    { id: U("c1e0e000", 2), agency_id: AG, client_id: CL1, period: prev2, data: REP(prev2, 9120, 9120), draft: DRAFT.replace("7.842,50 € de 9.120 €", "9.120 € de 9.120 €"), status: "enviado", approved_by: "u1", sent_at: ago(28), sent_via: "correo", updated_at: ago(28), created_at: ago(30) },
    { id: U("c1e0e000", 3), agency_id: AG, client_id: CL2, period: prev, data: REP(prev, 1650, 1650), draft: DRAFT, status: "enviado", approved_by: "u1", sent_at: ago(2), sent_via: "manual", updated_at: ago(2), created_at: ago(3) },
  ],
  agency_owner_links_cliente: { id: "ol3", token: "clienteportaltoken1234567", agency_id: AG, asset_id: null, client_id: CL1, contact_id: U("cccccccc", 2), purpose: "cliente", lead_ids: [], note: null, decision: null, views: 6, viewed_at: ago(3), expires_at: ahead(300), revoked_at: null, created_at: ago(30) },
};

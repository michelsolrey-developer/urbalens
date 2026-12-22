import "server-only";
/* Edificios y unidades: un edificio agrupa los inmuebles de una finca; un piso puede alquilarse por habitaciones. */
import { createAdminClient } from "@/lib/supabase/admin";
import { resolveProperty } from "@/lib/report/build";
import { readableAddress } from "@/lib/report/address";
import { getByRef } from "@/lib/sources/catastro";
import { addAssets, type Membership } from "./service";
import { listRentals, type RentalRow } from "./rentals";
import { arrearsByContract } from "./arrears";
import { notifyTeam } from "./selection";
import { floorRank, iteStatus, roomsError, typeFromUse, unitLabel, unitMix, type CatUnit, type IteStatus, type RoomInput } from "./buildings-core";
import { PROPERTY_TYPES, type PropertyType } from "./portals-core";

const db = () => createAdminClient();
const RC_ANY = /^[0-9A-Z]{14}([0-9A-Z]{6})?$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HOME: PropertyType[] = ["piso", "atico", "duplex", "estudio", "casa", "chalet"];
const MAX_UNITS = 300;

export const B_COLS = "id, name, address, parcel_ref, province, year_built, units_in_parcel, admin_name, admin_phone, admin_email, ite_last, ite_result, ite_next, notes, client_id, created_at, updated_at";
export type Building = {
  id: string; name: string; address: string | null; parcel_ref: string | null; province: string | null; year_built: number | null; units_in_parcel: number | null;
  admin_name: string | null; admin_phone: string | null; admin_email: string | null; ite_last: string | null; ite_result: string | null; ite_next: string | null;
  notes: string | null; client_id: string | null; created_at: string; updated_at: string;
};
export const U_COLS = "id, building_id, parent_id, client_id, title, address, ref_catastral, floor, door, property_type, operation, market_status, price, m2, publish_portals";
export type URow = { id: string; building_id: string | null; parent_id: string | null; client_id: string | null; title: string | null; address: string | null; ref_catastral: string | null; floor: string | null; door: string | null; property_type: PropertyType | null; operation: string | null; market_status: string | null; price: number | null; m2: number | null; publish_portals: boolean | null };

export function checkId(id: unknown, what = "el edificio"): string {
  if (typeof id !== "string" || !UUID.test(id)) throw new Error(`No encontramos ${what}. Vuelve a la lista y ábrelo de nuevo.`);
  return id;
}
const today = () => new Date().toISOString().slice(0, 10);
const typeName = (t: PropertyType | null) => (t ? PROPERTY_TYPES[t]?.es : null) ?? "Otro";

/* ------------------------------ Catastro ------------------------------ */

export type ParcelUnit = { ref: string; label: string; type: PropertyType; typeName: string; m2: number | null; use: string | null; floor: string | null; door: string | null; assetId: string | null };
export type Parcel = { parcelRef: string; name: string; address: string; place: string | null; province: string | null; year: number | null; units: ParcelUnit[]; buildingId: string | null; buildingName: string | null };

async function catastro(query: string): Promise<{ parcelRef: string; raw: string | null; province: string | null; units: (CatUnit & { address?: string | null })[] }> {
  if (process.env.UL_FIXTURES === "1") {
    const { fixtureParcel } = await import("@/lib/dev/fixtures/buildings");
    const fx = fixtureParcel(query);
    if (fx) return fx;
  }
  const rc = query.replace(/\s/g, "").toUpperCase();
  const p = await resolveProperty({ query: RC_ANY.test(rc) ? rc.slice(0, 14) : query, kind: "alquiler" });
  let raw = p.units.find((u) => u.address)?.address ?? (p.address && p.address !== p.parcelRef && p.address !== rc ? p.address : null);
  if (!raw && p.units[0]?.ref.length === 20) raw = (await getByRef(p.units[0].ref).catch(() => null))?.units[0]?.address ?? null;
  return { parcelRef: p.parcelRef, raw, province: p.province, units: p.units };
}

/** Busca la finca en el Catastro y marca las unidades que la agencia ya tiene en Inmuebles. */
export async function findParcel(agencyId: string, query: string): Promise<Parcel> {
  const q = query.trim();
  if (q.length < 3 || q.length > 200) throw new Error("Escribe la referencia catastral de la finca (14 caracteres) o la dirección con número.");
  let c: Awaited<ReturnType<typeof catastro>>;
  try { c = await catastro(q); } catch { throw new Error("El Catastro no ha respondido o no encuentra esa finca. Revisa la referencia o la dirección y vuelve a probar en un minuto."); }
  if (!c.units.length || !/^[0-9A-Z]{14}$/.test(c.parcelRef)) throw new Error("El Catastro no devuelve unidades para esa finca. Revisa la referencia o prueba con la dirección.");
  const units = c.units.slice(0, MAX_UNITS);
  const [{ data: have }, { data: b }] = await Promise.all([
    db().from("agency_assets").select("id, ref_catastral").eq("agency_id", agencyId).in("ref_catastral", units.map((u) => u.ref)),
    db().from("agency_buildings").select("id, name").eq("agency_id", agencyId).eq("parcel_ref", c.parcelRef).maybeSingle(),
  ]);
  const owned = new Map((have ?? []).map((a) => [a.ref_catastral as string, a.id as string]));
  const street = readableAddress((c.raw ?? "").replace(/\s+(Es|Pl|Pt):\s*\S+/gi, ""));
  const town = street.place?.replace(/^\d{5}\s+/, "").replace(/\s+\(.*\)$/, "") ?? null;
  const name = street.line || `Finca ${c.parcelRef}`;
  return {
    parcelRef: c.parcelRef, name, address: [name, town].filter(Boolean).join(", "), place: street.place, province: c.province,
    year: units.map((u) => u.yearBuilt).find((y): y is number => !!y && y > 1500) ?? null,
    units: units
      .map((u) => { const m2 = u.builtM2 ?? null; const type = typeFromUse(u.use, u.builtM2, u.floor); return { ref: u.ref, label: unitLabel(u), type, typeName: typeName(type), m2, use: u.use ?? null, floor: u.floor ?? null, door: u.door ?? null, assetId: owned.get(u.ref) ?? null }; })
      .sort((a, b) => floorRank(a.floor) - floorRank(b.floor) || a.label.localeCompare(b.label, "es", { numeric: true })),
    buildingId: (b?.id as string) ?? null, buildingName: (b?.name as string) ?? null,
  };
}

/** Une al edificio las unidades elegidas: las que ya están en Inmuebles se enlazan; las nuevas se crean. */
async function attach(m: Membership, b: { id: string; name: string; address: string | null; client_id?: string | null }, parcel: Parcel, refs: string[]) {
  const want = new Set(refs);
  const chosen = parcel.units.filter((u) => want.has(u.ref));
  if (!chosen.length) throw new Error("Marca al menos una unidad.");
  const existing = chosen.filter((u) => u.assetId).map((u) => u.assetId as string);
  const fresh = chosen.filter((u) => !u.assetId);
  if (existing.length) {
    await db().from("agency_assets").update({ building_id: b.id, updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).in("id", existing);
    // Las que no tienen cliente pasan a ser del cliente del edificio.
    if (b.client_id) await db().from("agency_assets").update({ client_id: b.client_id }).eq("agency_id", m.agency.id).in("id", existing).is("client_id", null);
  }
  let created = 0;
  if (fresh.length) {
    const r = await addAssets(m.agency.id, fresh.map((u) => ({ title: `${b.name} · ${u.label}`, address: b.address ?? b.name, ref_catastral: u.ref, floor: u.floor, door: u.door, m2: u.m2, operation: "alquiler" as const })), { source: "manual", agentId: m.userId });
    created = r.ids.length;
    const byType = new Map<PropertyType, string[]>();
    for (const u of fresh) byType.set(u.type, [...(byType.get(u.type) ?? []), u.ref]);
    await Promise.all([...byType].map(([type, rcs]) => db().from("agency_assets").update({ building_id: b.id, property_type: type }).eq("agency_id", m.agency.id).in("ref_catastral", rcs)));
  }
  return { created, joined: existing.length };
}

export async function createBuilding(m: Membership, input: { query: string; refs: string[]; name?: string | null; clientId?: string | null }) {
  if (!Array.isArray(input.refs) || input.refs.length > MAX_UNITS || input.refs.some((r) => typeof r !== "string" || !/^[0-9A-Z]{20}$/.test(r))) throw new Error("La lista de unidades no es válida. Vuelve a buscar la finca.");
  const parcel = await findParcel(m.agency.id, input.query);
  if (parcel.buildingId) throw new Error(`Esa finca ya está en tu cartera como «${parcel.buildingName}». Ábrela y usa «Añadir unidades».`);
  const name = (input.name?.trim() || parcel.name).slice(0, 200);
  let client_id: string | null = null;
  if (input.clientId) {
    const { data: c } = await db().from("agency_clients").select("id").eq("agency_id", m.agency.id).eq("id", checkId(input.clientId, "el cliente")).maybeSingle();
    if (!c) throw new Error("No encontramos ese cliente. Elige otro o déjalo sin cliente.");
    client_id = c.id as string;
  }
  const { data, error } = await db().from("agency_buildings").insert({
    agency_id: m.agency.id, name, address: parcel.address.slice(0, 300), parcel_ref: parcel.parcelRef, province: parcel.province?.slice(0, 4) ?? null,
    year_built: parcel.year, units_in_parcel: parcel.units.length, client_id, created_by: m.userId,
  }).select("id").single();
  if (error || !data) throw new Error(error?.code === "23505" ? "Esa finca ya está en tu cartera." : "No hemos podido crear el edificio. Vuelve a probar.");
  const id = data.id as string;
  const r = await attach(m, { id, name, address: parcel.address, client_id }, parcel, input.refs);
  return { id, name, ...r };
}

async function getBuilding(agencyId: string, id: string): Promise<Building> {
  const { data } = await db().from("agency_buildings").select(B_COLS).eq("agency_id", agencyId).eq("id", checkId(id)).maybeSingle();
  if (!data) throw new Error("No encontramos el edificio. Vuelve a la lista y ábrelo de nuevo.");
  return data as unknown as Building;
}

export async function addUnits(m: Membership, buildingId: string, refs: string[]) {
  const b = await getBuilding(m.agency.id, buildingId);
  if (!b.parcel_ref) throw new Error("Este edificio no tiene referencia catastral: añade las unidades desde la ficha de cada inmueble.");
  if (!Array.isArray(refs) || refs.length > MAX_UNITS || refs.some((r) => typeof r !== "string" || !/^[0-9A-Z]{20}$/.test(r))) throw new Error("La lista de unidades no es válida.");
  const parcel = await findParcel(m.agency.id, b.parcel_ref);
  return attach(m, b, parcel, refs);
}

/** Las unidades de la finca que aún no están en el edificio (para «Añadir unidades»). */
export async function missingUnits(agencyId: string, buildingId: string) {
  const b = await getBuilding(agencyId, buildingId);
  if (!b.parcel_ref) return { building: b, units: [] as ParcelUnit[] };
  const parcel = await findParcel(agencyId, b.parcel_ref);
  const { data: inB } = await db().from("agency_assets").select("ref_catastral").eq("agency_id", agencyId).eq("building_id", b.id);
  const mine = new Set((inB ?? []).map((a) => a.ref_catastral as string));
  return { building: b, units: parcel.units.filter((u) => !mine.has(u.ref)) };
}

const clip = (v: unknown, max: number, what: string) => {
  if (v == null || v === "") return null;
  const s = String(v).trim();
  if (s.length > max) throw new Error(`${what}: hasta ${max} caracteres.`);
  return s || null;
};

export type BuildingPatch = { name?: string; admin_name?: string | null; admin_phone?: string | null; admin_email?: string | null; ite_last?: string | null; ite_result?: string | null; ite_next?: string | null; notes?: string | null };

export async function updateBuilding(m: Membership, id: string, p: BuildingPatch) {
  const b = await getBuilding(m.agency.id, id);
  const name = p.name === undefined ? b.name : clip(p.name, 200, "El nombre");
  if (!name) throw new Error("Pon un nombre al edificio, por ejemplo la calle y el número.");
  const phone = p.admin_phone === undefined ? b.admin_phone : clip(p.admin_phone, 40, "El teléfono");
  if (phone && !/^[+\d\s().-]{6,40}$/.test(phone)) throw new Error("El teléfono solo lleva números, espacios y el prefijo (+34).");
  const email = p.admin_email === undefined ? b.admin_email : clip(p.admin_email, 200, "El correo");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Revisa el correo del administrador: falta la @ o el dominio.");
  const date = (v: string | null | undefined, cur: string | null, what: string) => { if (v === undefined) return cur; if (!v) return null; if (!DATE.test(v) || Number.isNaN(Date.parse(v))) throw new Error(`${what}: usa una fecha válida.`); return v; };
  const ite_last = date(p.ite_last, b.ite_last, "La última ITE");
  const ite_next = date(p.ite_next, b.ite_next, "La próxima ITE");
  if (ite_last && ite_last > today()) throw new Error("La última ITE no puede ser una fecha futura.");
  const ite_result = p.ite_result === undefined ? b.ite_result : p.ite_result || null;
  if (ite_result && !["favorable", "condicionada", "desfavorable"].includes(ite_result)) throw new Error("El resultado de la ITE es favorable, condicionada o desfavorable.");
  const row = { name, admin_name: p.admin_name === undefined ? b.admin_name : clip(p.admin_name, 200, "El administrador"), admin_phone: phone, admin_email: email, ite_last, ite_next, ite_result, notes: p.notes === undefined ? b.notes : clip(p.notes, 2000, "Las notas"), updated_at: new Date().toISOString() };
  await db().from("agency_buildings").update(row).eq("agency_id", m.agency.id).eq("id", b.id);
  return { ...b, ...row };
}

/** Une un inmueble suelto a un edificio (o lo saca, con null). Sus habitaciones le siguen. */
export async function assignToBuilding(m: Membership, assetId: string, buildingId: string | null) {
  checkId(assetId, "el inmueble");
  const { data: a } = await db().from("agency_assets").select("id, parent_id, client_id").eq("agency_id", m.agency.id).eq("id", assetId).maybeSingle();
  if (!a) throw new Error("No encontramos el inmueble.");
  if (a.parent_id) throw new Error("Las habitaciones van con su piso: cambia el edificio del piso.");
  const b = buildingId ? await getBuilding(m.agency.id, buildingId) : null;
  const at = new Date().toISOString();
  // Si el inmueble no tiene cliente, toma el del edificio (y sus habitaciones también).
  const inherit = !a.client_id && b?.client_id ? { client_id: b.client_id } : {};
  await db().from("agency_assets").update({ building_id: b?.id ?? null, updated_at: at, ...inherit }).eq("agency_id", m.agency.id).eq("id", assetId);
  await db().from("agency_assets").update({ building_id: b?.id ?? null, updated_at: at, ...inherit }).eq("agency_id", m.agency.id).eq("parent_id", assetId);
  return { building: b ? { id: b.id, name: b.name } : null };
}

/** Divide un piso en habitaciones: cada una es un inmueble hijo con su contrato, cobros e impagos. */
export async function splitRooms(m: Membership, assetId: string, rooms: RoomInput[]) {
  checkId(assetId, "el inmueble");
  const { data: a } = await db().from("agency_assets").select("id, title, address, floor, door, m2, property_type, parent_id, building_id, client_id, report_status, report_id, property_id, alert_level, alerts").eq("agency_id", m.agency.id).eq("id", assetId).maybeSingle();
  if (!a) throw new Error("No encontramos el inmueble.");
  if (a.parent_id) throw new Error("Una habitación no se puede dividir otra vez.");
  if (a.property_type && !HOME.includes(a.property_type as PropertyType)) throw new Error("Solo las viviendas se alquilan por habitaciones.");
  const { count } = await db().from("agency_assets").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).eq("parent_id", assetId);
  if (count) throw new Error("Este piso ya está dividido en habitaciones.");
  const clean = rooms.map((r) => ({ name: String(r.name ?? "").trim(), m2: r.m2 == null ? null : Number(r.m2), rent: r.rent == null ? null : Number(r.rent) }));
  const err = roomsError(clean, a.m2 ? Number(a.m2) : null);
  if (err) throw new Error(err);
  const base = (a.title as string | null) || (a.address as string | null) || "Piso";
  const at = new Date().toISOString();
  // aislado: cada habitación lleva agency_id: m.agency.id
  const { data, error } = await db().from("agency_assets").insert(clean.map((r) => ({
    agency_id: m.agency.id, parent_id: a.id, building_id: a.building_id, client_id: a.client_id ?? null, property_type: "habitacion", operation: "alquiler", title: `${base} · ${r.name}`.slice(0, 300),
    address: a.address, floor: a.floor, door: a.door, m2: r.m2, price: r.rent, source: "manual", agent_id: m.userId,
    // Comparten el informe del piso: no se genera otro.
    report_status: a.report_status, report_id: a.report_id, property_id: a.property_id, alert_level: a.alert_level, alerts: a.alerts, updated_at: at,
  }))).select("id");
  if (error) throw new Error("No hemos podido crear las habitaciones. Vuelve a probar.");
  await db().from("agency_assets").update({ operation: "alquiler", updated_at: at }).eq("agency_id", m.agency.id).eq("id", a.id);
  return { ids: (data ?? []).map((d) => d.id as string) };
}

/* ------------------------------ Lectura ------------------------------ */

export type UnitStatus = { tone: "ok" | "warn" | "no" | ""; text: string };
export type UnitView = { id: string; label: string; type: string; m2: number | null; status: UnitStatus; tenant: string | null; amount: number | null; perMonth: boolean; room: boolean; rented: boolean; contractId: string | null };
export type BuildingStats = { units: number; rented: number; rent: number; unpaid: number; incidents: number; forSale: { label: string; price: number | null }[]; m2: number; mix: string[] };

function labelOf(u: URow, bName: string): string {
  if (u.parent_id) return u.title?.split(" · ").pop() || "Habitación";
  if (u.title?.startsWith(`${bName} · `)) return u.title.slice(bName.length + 3);
  if (u.floor || u.door) return unitLabel({ floor: u.floor, door: u.door });
  return u.title || u.address || "Unidad";
}

function statusOf(u: URow, r: RentalRow | undefined, impago: boolean): UnitStatus {
  if (r) return impago ? { tone: "no", text: u.parent_id ? "Alquilada · impago" : "Alquilado · impago" } : { tone: "ok", text: u.parent_id ? "Alquilada" : "Alquilado" };
  if (u.operation === "venta") return u.market_status === "reservado" ? { tone: "warn", text: "Reservado" } : u.market_status === "vendido" ? { tone: "ok", text: "Vendido" } : { tone: "", text: "En venta" };
  if (u.publish_portals) return { tone: "", text: "Libre · en portales" };
  return { tone: "", text: u.parent_id ? "Libre" : "Libre" };
}

export function compute(b: Pick<Building, "name">, units: URow[], rentals: Map<string, RentalRow>, impagos: Set<string>) {
  const top = units.filter((u) => !u.parent_id).sort((x, y) => floorRank(x.floor) - floorRank(y.floor) || labelOf(x, b.name).localeCompare(labelOf(y, b.name), "es", { numeric: true }));
  const kids = new Map<string, URow[]>();
  for (const u of units) if (u.parent_id) kids.set(u.parent_id, [...(kids.get(u.parent_id) ?? []), u]);
  const view = (u: URow): UnitView => {
    const r = rentals.get(u.id);
    return { id: u.id, label: labelOf(u, b.name), type: typeName(u.property_type), m2: u.m2 != null ? Number(u.m2) : null, status: statusOf(u, r, !!r && impagos.has(r.id)), tenant: r?.tenant?.full_name ?? null,
      amount: r?.rent ?? (u.price != null ? Number(u.price) : null), perMonth: !!r || u.operation !== "venta", room: !!u.parent_id, rented: !!r, contractId: r?.id ?? null };
  };
  const rows: UnitView[] = [];
  let rented = 0;
  for (const u of top) {
    const ch = (kids.get(u.id) ?? []).sort((x, y) => labelOf(x, b.name).localeCompare(labelOf(y, b.name), "es", { numeric: true })).map(view);
    const v = view(u);
    if (ch.length) {
      const n = ch.filter((c) => c.rented).length;
      v.type = `${v.type} · por habitaciones`;
      v.status = { tone: ch.some((c) => c.status.tone === "no") ? "no" : n === ch.length ? "ok" : n ? "warn" : "", text: `${n} de ${ch.length} alquiladas` };
      v.amount = ch.reduce((s, c) => s + (c.rented ? c.amount ?? 0 : 0), 0) || null;
      v.perMonth = true; v.rented = n > 0;
    }
    if (v.rented) rented++;
    rows.push(v, ...ch);
  }
  const all = units.map((u) => rentals.get(u.id)).filter((r): r is RentalRow => !!r);
  const stats: BuildingStats = {
    units: top.length, rented,
    rent: all.reduce((s, r) => s + (r.month?.due ?? r.rent ?? 0), 0),
    unpaid: all.reduce((s, r) => s + Math.max(0, (r.month?.due ?? 0) - (r.month?.paid ?? 0)), 0),
    incidents: all.reduce((s, r) => s + r.openIncidents, 0),
    forSale: top.filter((u) => u.operation === "venta" && !["vendido"].includes(u.market_status ?? "")).map((u) => ({ label: labelOf(u, b.name), price: u.price != null ? Number(u.price) : null })),
    m2: Math.round(top.reduce((s, u) => s + (u.m2 ? Number(u.m2) : 0), 0)),
    mix: unitMix(top.map((u) => u.property_type)),
  };
  return { rows, stats };
}

export async function unitContext(agencyId: string) {
  const [rentals, arrears] = await Promise.all([listRentals(agencyId), arrearsByContract(agencyId)]);
  return { rentals: new Map(rentals.map((r) => [r.assetId, r])), impagos: new Set([...arrears.keys()]) };
}

export type BuildingListItem = Building & { stats: BuildingStats; ite: IteStatus };

export async function listBuildings(agencyId: string, q?: string): Promise<BuildingListItem[]> {
  const { data } = await db().from("agency_buildings").select(B_COLS).eq("agency_id", agencyId).order("name").limit(500);
  let list = (data ?? []) as unknown as Building[];
  const needle = q?.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (needle) list = list.filter((b) => [b.name, b.address, b.parcel_ref, b.admin_name].some((x) => x?.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").includes(needle)));
  if (!list.length) return [];
  const [{ data: us }, ctx] = await Promise.all([
    db().from("agency_assets").select(U_COLS).eq("agency_id", agencyId).in("building_id", list.map((b) => b.id)).limit(5000),
    unitContext(agencyId),
  ]);
  const units = (us ?? []) as unknown as URow[];
  const day = today();
  return list.map((b) => ({ ...b, stats: compute(b, units.filter((u) => u.building_id === b.id), ctx.rentals, ctx.impagos).stats, ite: iteStatus(b, day) }));
}

export async function countBuildings(agencyId: string) {
  const { count } = await db().from("agency_buildings").select("id", { count: "exact", head: true }).eq("agency_id", agencyId);
  return count ?? 0;
}

export async function buildingView(agencyId: string, id: string) {
  const b = await getBuilding(agencyId, id);
  const [{ data: us }, ctx] = await Promise.all([
    db().from("agency_assets").select(U_COLS).eq("agency_id", agencyId).eq("building_id", b.id).limit(2000),
    unitContext(agencyId),
  ]);
  const { rows, stats } = compute(b, (us ?? []) as unknown as URow[], ctx.rentals, ctx.impagos);
  return { building: b, units: rows, stats, ite: iteStatus(b, today()) };
}

/** Para la ficha del inmueble: su edificio, los edificios a los que se puede unir y sus habitaciones. */
export async function assetBuilding(agencyId: string, asset: { id: string; building_id?: string | null; parent_id?: string | null }) {
  const [{ data: bs }, { data: rooms }] = await Promise.all([
    db().from("agency_buildings").select("id, name").eq("agency_id", agencyId).order("name").limit(500),
    db().from("agency_assets").select("id, title, m2, price").eq("agency_id", agencyId).eq("parent_id", asset.id).limit(50),
  ]);
  const buildings = (bs ?? []) as { id: string; name: string }[];
  return {
    building: buildings.find((b) => b.id === asset.building_id) ?? null, buildings,
    rooms: (rooms ?? []).map((r) => ({ id: r.id as string, name: (r.title as string | null)?.split(" · ").pop() ?? "Habitación", m2: r.m2 as number | null, rent: r.price as number | null })),
  };
}

/* ------------------------------ Aviso diario de la ITE ------------------------------ */

/** Cada día: avisa al equipo de las ITE caducadas o que vencen en 90 días (una vez por fecha de vencimiento). */
export async function dailyIte() {
  // aislado: recorre todas las agencias; cada aviso va a la agencia de su edificio
  const { data } = await db().from("agency_buildings").select("id, agency_id, name, province, year_built, ite_last, ite_next, ite_result").limit(5000);
  const day = today();
  let n = 0;
  for (const b of data ?? []) {
    const s = iteStatus(b as Parameters<typeof iteStatus>[0], day);
    if (s.tone !== "no" && s.tone !== "warn") continue;
    if (!b.ite_last && !b.ite_next && s.tone === "no" && !b.year_built) continue;
    await notifyTeam(b.agency_id as string, null, `ite-${b.id}-${s.due ?? "x"}-${s.tone}`, `ITE de ${b.name}: ${s.text.toLowerCase()}`, "Revisa la inspección técnica del edificio y anota la fecha y el resultado en su ficha.", `/panel/edificios/${b.id}`);
    n++;
  }
  return n;
}

import "server-only";
/* Clientes propietarios: personas o sociedades dueñas de inmuebles y edificios; informe, portal y honorarios por cliente. */
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { enqueue, registerJob } from "@/lib/jobs/queue";
import { assertWritable, type Membership } from "./service";
import { audit } from "./audit-log";
import { notifyTeam } from "./selection";
import { publicUrl } from "./visits";
import { sendPlain } from "./connections";
import { checkId, compute, U_COLS, unitContext, type UnitView, type URow } from "./buildings";
import { K_COLS, people, where, type KRow } from "./rentals";
import { unitMix } from "./buildings-core";
import { clientReportData, clientReportText, feeError, feeFor, feeText, maskTaxId, normTaxId, taxIdError, type ClientKind, type ClientReportData, type FeeType } from "./clients-core";
import { INCIDENT_LABEL, monthName, reportData, round2, type Incident, type Payment, type RentUpdate } from "./rentals-core";

const db = () => createAdminClient();
const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const PORTAL_DAYS = 365;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE = /^[+\d\s().-]{6,40}$/;
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const monthOf = (d = new Date()) => `${d.toISOString().slice(0, 7)}-01`;
const prevMonth = (d = new Date()) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 10);

export const C_COLS = "id, kind, name, tax_id, contact_id, email, phone, fee_type, fee_value, notes, created_at, updated_at";
export type Client = {
  id: string; kind: ClientKind; name: string; tax_id: string | null; contact_id: string | null; email: string | null; phone: string | null;
  fee_type: FeeType; fee_value: number | null; notes: string | null; created_at: string; updated_at: string;
};

export async function getClient(agencyId: string, id: string): Promise<Client> {
  const { data } = await db().from("agency_clients").select(C_COLS).eq("agency_id", agencyId).eq("id", checkId(id, "el cliente")).maybeSingle();
  if (!data) throw new Error("No encontramos el cliente. Vuelve a la lista y ábrelo de nuevo.");
  return { ...(data as unknown as Client), fee_value: data.fee_value != null ? Number(data.fee_value) : null };
}

/** Para los selectores: los clientes de la agencia por orden alfabético. */
export async function clientOptions(agencyId: string) {
  const { data } = await db().from("agency_clients").select("id, name, kind").eq("agency_id", agencyId).order("name").limit(1000);
  return (data ?? []) as { id: string; name: string; kind: ClientKind }[];
}

/* ------------------------------ Alta y edición ------------------------------ */

export type ClientInput = { kind?: unknown; name?: unknown; taxId?: unknown; contactId?: unknown; email?: unknown; phone?: unknown; feeType?: unknown; feeValue?: unknown; notes?: unknown };

const text = (v: unknown, max: number, what: string) => {
  if (v == null) return null;
  const s = String(v).trim();
  if (s.length > max) throw new Error(`${what}: hasta ${max} caracteres.`);
  return s || null;
};

async function clean(agencyId: string, i: ClientInput, cur?: Client) {
  const kind = (i.kind === undefined ? cur?.kind : i.kind) as ClientKind | undefined;
  if (kind !== "persona" && kind !== "sociedad") throw new Error("Elige si el cliente es una persona o una sociedad.");
  const name = i.name === undefined ? cur?.name ?? null : text(i.name, 200, "El nombre");
  if (!name || name.length < 2) throw new Error(kind === "sociedad" ? "Escribe la razón social, por ejemplo «Inversiones Verdi SL»." : "Escribe el nombre y los apellidos del cliente.");
  const rawTax = i.taxId === undefined ? cur?.tax_id ?? null : text(i.taxId, 30, "El NIF/CIF");
  const tax_id = rawTax ? normTaxId(rawTax) : null;
  const taxErr = tax_id ? taxIdError(kind, tax_id) : null;
  if (taxErr) throw new Error(taxErr);
  const email = i.email === undefined ? cur?.email ?? null : text(i.email, 200, "El correo");
  if (email && !EMAIL.test(email)) throw new Error("Revisa el correo para los informes: falta la @ o el dominio.");
  const phone = i.phone === undefined ? cur?.phone ?? null : text(i.phone, 40, "El teléfono");
  if (phone && !PHONE.test(phone)) throw new Error("El teléfono solo lleva números, espacios y el prefijo (+34).");
  const fee_type = (i.feeType === undefined ? cur?.fee_type ?? "ninguno" : String(i.feeType)) as FeeType;
  const rawFee = i.feeValue === undefined ? cur?.fee_value ?? null : i.feeValue === "" || i.feeValue == null ? null : Number(String(i.feeValue).replace(",", "."));
  const fErr = feeError(fee_type, rawFee);
  if (fErr) throw new Error(fErr);
  const fee_value = fee_type === "ninguno" ? null : round2(Number(rawFee));
  let contact_id = i.contactId === undefined ? cur?.contact_id ?? null : (i.contactId ? String(i.contactId) : null);
  if (contact_id) {
    const { data: c } = await db().from("agency_contacts").select("id").eq("agency_id", agencyId).eq("id", checkId(contact_id, "el contacto")).maybeSingle();
    if (!c) throw new Error("No encontramos ese contacto. Elige otro o déjalo vacío.");
    contact_id = c.id as string;
  }
  const notes = i.notes === undefined ? cur?.notes ?? null : text(i.notes, 2000, "Las notas");
  return { kind, name, tax_id, email, phone, fee_type, fee_value, contact_id, notes };
}

/** Crea un cliente y, si se indican, le asigna inmuebles sueltos y edificios. */
export async function createClient(m: Membership, i: ClientInput & { assetIds?: unknown; buildingIds?: unknown }) {
  assertWritable(m.agency);
  const row = await clean(m.agency.id, i);
  if (row.tax_id) {
    const { data: dup } = await db().from("agency_clients").select("id, name").eq("agency_id", m.agency.id).eq("tax_id", row.tax_id).maybeSingle();
    if (dup) throw new Error(`Ya tienes un cliente con ese NIF/CIF: «${dup.name}».`);
  }
  const { data, error } = await db().from("agency_clients").insert({ agency_id: m.agency.id, ...row, created_by: m.userId }).select("id").single();
  if (error || !data) throw new Error("No hemos podido crear el cliente. Vuelve a probar.");
  const id = data.id as string;
  const assets = ids(i.assetIds), buildings = ids(i.buildingIds);
  for (const b of buildings) await assignBuilding(m, b, id);
  if (assets.length) await setAssets(m, assets, id);
  return { id, name: row.name, assets: assets.length, buildings: buildings.length };
}

function ids(v: unknown): string[] {
  if (v == null) return [];
  const list = Array.isArray(v) ? v : [v];
  if (list.length > 500) throw new Error("Como mucho 500 inmuebles de una vez.");
  return [...new Set(list.map((x) => checkId(x, "el inmueble")))];
}

export async function updateClient(m: Membership, id: string, i: ClientInput) {
  assertWritable(m.agency);
  const cur = await getClient(m.agency.id, id);
  const row = await clean(m.agency.id, i, cur);
  if (row.tax_id && row.tax_id !== cur.tax_id) {
    const { data: dup } = await db().from("agency_clients").select("id, name").eq("agency_id", m.agency.id).eq("tax_id", row.tax_id).neq("id", cur.id).maybeSingle();
    if (dup) throw new Error(`Ya tienes un cliente con ese NIF/CIF: «${dup.name}».`);
  }
  await db().from("agency_clients").update({ ...row, updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", cur.id);
  return { ...cur, ...row };
}

/* ------------------------------ Asignar inmuebles y edificios ------------------------------ */

async function setAssets(m: Membership, assetIds: string[], clientId: string | null) {
  const { data: as } = await db().from("agency_assets").select("id, parent_id").eq("agency_id", m.agency.id).in("id", assetIds);
  const found = (as ?? []).filter((a) => !a.parent_id).map((a) => a.id as string);
  if (!found.length) throw new Error("No encontramos esos inmuebles. Las habitaciones van con su piso: asigna el piso.");
  const at = new Date().toISOString();
  await db().from("agency_assets").update({ client_id: clientId, updated_at: at }).eq("agency_id", m.agency.id).in("id", found);
  await db().from("agency_assets").update({ client_id: clientId, updated_at: at }).eq("agency_id", m.agency.id).in("parent_id", found);
  return found.length;
}

/** Cambia el cliente de un inmueble (o lo deja sin cliente, con null). Sus habitaciones le siguen. */
export async function assignAsset(m: Membership, assetId: string, clientId: string | null) {
  assertWritable(m.agency);
  checkId(assetId, "el inmueble");
  const { data: a } = await db().from("agency_assets").select("id, parent_id").eq("agency_id", m.agency.id).eq("id", assetId).maybeSingle();
  if (!a) throw new Error("No encontramos el inmueble.");
  if (a.parent_id) throw new Error("Las habitaciones son del cliente de su piso: cambia el cliente del piso.");
  const c = clientId ? await getClient(m.agency.id, clientId) : null;
  await setAssets(m, [assetId], c?.id ?? null);
  return { client: c ? { id: c.id, name: c.name } : null };
}

/** Asigna un edificio a un cliente: todas sus unidades pasan a él, salvo las que tienen otro dueño. */
export async function assignBuilding(m: Membership, buildingId: string, clientId: string | null) {
  assertWritable(m.agency);
  const { data: b } = await db().from("agency_buildings").select("id, name, client_id").eq("agency_id", m.agency.id).eq("id", checkId(buildingId)).maybeSingle();
  if (!b) throw new Error("No encontramos el edificio.");
  const c = clientId ? await getClient(m.agency.id, clientId) : null;
  const at = new Date().toISOString();
  await db().from("agency_buildings").update({ client_id: c?.id ?? null, updated_at: at }).eq("agency_id", m.agency.id).eq("id", b.id);
  // Pasan las unidades sin cliente y las que eran del cliente anterior del edificio.
  await db().from("agency_assets").update({ client_id: c?.id ?? null, updated_at: at }).eq("agency_id", m.agency.id).eq("building_id", b.id).is("client_id", null);
  if (b.client_id && b.client_id !== c?.id) await db().from("agency_assets").update({ client_id: c?.id ?? null, updated_at: at }).eq("agency_id", m.agency.id).eq("building_id", b.id).eq("client_id", b.client_id);
  return { building: { id: b.id as string, name: b.name as string }, client: c ? { id: c.id, name: c.name } : null };
}

/** Inmuebles y edificios sin cliente, para el alta de un cliente. */
export async function unassigned(agencyId: string) {
  const [{ data: as }, { data: bs }] = await Promise.all([
    db().from("agency_assets").select("id, title, address, operation, price, building_id").eq("agency_id", agencyId).is("client_id", null).is("parent_id", null).is("building_id", null).order("address").limit(300),
    db().from("agency_buildings").select("id, name").eq("agency_id", agencyId).is("client_id", null).order("name").limit(200),
  ]);
  const op = (o: string | null) => (o === "venta" ? "Venta" : o === "alquiler" ? "Alquiler" : o === "alquiler_temporada" ? "Temporada" : "Inmueble");
  return {
    assets: (as ?? []).map((a) => ({ id: a.id as string, label: ((a.title as string | null) || (a.address as string | null) || "Inmueble"), sub: `${op(a.operation as string | null)}${a.price ? ` · ${Number(a.price).toLocaleString("es-ES")} €` : ""}` })),
    buildings: (bs ?? []).map((b) => ({ id: b.id as string, label: b.name as string })),
  };
}

/* ------------------------------ Lectura ------------------------------ */

export type ClientStats = { units: number; rented: number; rent: number; unpaid: number; incidents: number; awaiting: number; buildings: number; loose: number; mix: string; fee: number };
export type ClientListItem = Client & { stats: ClientStats; taxShown: string | null; report: { period: string; status: string } | null };

type Ctx = Awaited<ReturnType<typeof unitContext>>;

function statsOf(c: Client, units: URow[], ctx: Ctx): ClientStats {
  const s = compute({ name: "" }, units, ctx.rentals, ctx.impagos).stats;
  const top = units.filter((u) => !u.parent_id);
  const bIds = new Set(top.map((u) => u.building_id).filter(Boolean));
  const loose = top.filter((u) => !u.building_id);
  const looseMix = unitMix(loose.map((u) => u.property_type));
  const mix = [bIds.size ? `${bIds.size} ${bIds.size === 1 ? "edificio" : "edificios"}` : null, looseMix.length ? (bIds.size ? `${loose.length} ${loose.length === 1 ? "inmueble suelto" : "inmuebles sueltos"}` : looseMix.join(" · ")) : null].filter(Boolean).join(" · ");
  const rentals = units.map((u) => ctx.rentals.get(u.id)).filter((r) => !!r);
  const collected = rentals.reduce((t, r) => t + (r!.month?.paid ?? 0), 0);
  return {
    units: s.units, rented: s.rented, rent: round2(s.rent), unpaid: round2(s.unpaid), incidents: s.incidents, awaiting: rentals.reduce((t, r) => t + r!.awaitingOwner, 0),
    buildings: bIds.size, loose: loose.length, mix: mix || "Sin inmuebles", fee: feeFor(c.fee_type, c.fee_value, { collected, rentedUnits: rentals.length }),
  };
}

export async function listClients(agencyId: string, q?: string): Promise<ClientListItem[]> {
  const [{ data }, { data: cs }] = await Promise.all([
    db().from("agency_clients").select(C_COLS).eq("agency_id", agencyId).order("name").limit(1000),
    db().from("agency_contacts").select("id, full_name").eq("agency_id", agencyId).limit(5000),
  ]);
  let list = (data ?? []).map((c) => ({ ...(c as unknown as Client), fee_value: c.fee_value != null ? Number(c.fee_value) : null }));
  const needle = q?.trim() ? norm(q.trim()) : "";
  if (needle) {
    const contact = new Map((cs ?? []).map((c) => [c.id as string, c.full_name as string]));
    list = list.filter((c) => [c.name, c.tax_id, c.email, c.contact_id ? contact.get(c.contact_id) : null].some((x) => x && norm(x).includes(needle)));
  }
  if (!list.length) return [];
  const ids = list.map((c) => c.id);
  const [{ data: us }, ctx, { data: reps }] = await Promise.all([
    db().from("agency_assets").select(U_COLS).eq("agency_id", agencyId).in("client_id", ids).limit(10000),
    unitContext(agencyId),
    db().from("agency_client_reports").select("client_id, period, status").eq("agency_id", agencyId).in("client_id", ids).gte("period", prevMonth()).limit(5000),
  ]);
  const units = (us ?? []) as unknown as URow[];
  return list.map((c) => {
    const rep = (reps ?? []).filter((r) => r.client_id === c.id).sort((a, b) => String(b.period).localeCompare(String(a.period)))[0];
    return { ...c, stats: statsOf(c, units.filter((u) => u.client_id === c.id), ctx), taxShown: maskTaxId(c.kind, c.tax_id), report: rep ? { period: rep.period as string, status: rep.status as string } : null };
  });
}

export async function countClients(agencyId: string) {
  const { count } = await db().from("agency_clients").select("id", { count: "exact", head: true }).eq("agency_id", agencyId);
  return count ?? 0;
}

export type ClientGroup = { building: { id: string; name: string } | null; units: UnitView[] };

/** La ficha del cliente: sus cifras, sus edificios e inmuebles, el portal y los informes. */
export async function clientView(agencyId: string, id: string) {
  const c = await getClient(agencyId, id);
  const [{ data: us }, ctx, { data: reps }, { data: link }, contact] = await Promise.all([
    db().from("agency_assets").select(U_COLS).eq("agency_id", agencyId).eq("client_id", c.id).limit(3000),
    unitContext(agencyId),
    db().from("agency_client_reports").select("id, period, status, draft, data, sent_at, sent_via, updated_at").eq("agency_id", agencyId).eq("client_id", c.id).order("period", { ascending: false }).limit(12),
    db().from("agency_owner_links").select("token, views, viewed_at").eq("agency_id", agencyId).eq("client_id", c.id).eq("purpose", "cliente").is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    c.contact_id ? db().from("agency_contacts").select("id, full_name, email, phone").eq("agency_id", agencyId).eq("id", c.contact_id).maybeSingle().then((r) => r.data) : Promise.resolve(null),
  ]);
  const units = (us ?? []) as unknown as URow[];
  const bIds = [...new Set(units.map((u) => u.building_id).filter((x): x is string => !!x))];
  const { data: bs } = bIds.length ? await db().from("agency_buildings").select("id, name").eq("agency_id", agencyId).in("id", bIds) : { data: [] };
  const groups: ClientGroup[] = [];
  for (const b of (bs ?? []).sort((x, y) => String(x.name).localeCompare(String(y.name), "es", { numeric: true }))) {
    groups.push({ building: { id: b.id as string, name: b.name as string }, units: compute({ name: b.name as string }, units.filter((u) => u.building_id === b.id), ctx.rentals, ctx.impagos).rows });
  }
  const loose = units.filter((u) => !u.building_id);
  if (loose.length) {
    const rows = compute({ name: "" }, loose, ctx.rentals, ctx.impagos).rows;
    const byId = new Map(loose.map((u) => [u.id, u]));
    groups.push({ building: null, units: rows.map((r) => (r.room ? r : { ...r, label: byId.get(r.id)?.title || byId.get(r.id)?.address || r.label })) });
  }
  return {
    client: c, contact: contact as { id: string; full_name: string; email: string | null; phone: string | null } | null,
    stats: statsOf(c, units, ctx), groups, feeText: feeText(c.fee_type, c.fee_value),
    portal: link ? { link: `${publicUrl()}/propietario/${link.token}`, views: (link.views as number) ?? 0, viewedAt: (link.viewed_at as string | null) ?? null } : null,
    reports: (reps ?? []) as { id: string; period: string; status: string; draft: string | null; data: ClientReportData; sent_at: string | null; sent_via: string | null; updated_at: string }[],
  };
}

/** Para la ficha del inmueble y del edificio: su cliente y si lo hereda del edificio. */
export async function assetClient(agencyId: string, asset: { client_id?: string | null; building_id?: string | null }) {
  const [opts, { data: b }] = await Promise.all([
    clientOptions(agencyId),
    asset.building_id ? db().from("agency_buildings").select("id, name, client_id").eq("agency_id", agencyId).eq("id", asset.building_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const client = opts.find((c) => c.id === asset.client_id) ?? null;
  return { client, options: opts, fromBuilding: !!client && !!b && b.client_id === client.id ? { id: b.id as string, name: b.name as string } : null };
}

/* ------------------------------ Portal del cliente ------------------------------ */

/** Enlace del portal del cliente (uno vigente por cliente; se reutiliza). */
export async function clientPortal(m: Membership, id: string) {
  assertWritable(m.agency);
  const c = await getClient(m.agency.id, id);
  const { data: cur } = await db().from("agency_owner_links").select("token").eq("agency_id", m.agency.id).eq("client_id", c.id).eq("purpose", "cliente").is("revoked_at", null).gt("expires_at", new Date().toISOString()).limit(1).maybeSingle();
  if (cur) return { link: `${publicUrl()}/propietario/${cur.token}`, created: false, client: c };
  const token = randomBytes(18).toString("base64url");
  const { error } = await db().from("agency_owner_links").insert({ token, agency_id: m.agency.id, client_id: c.id, asset_id: null, contact_id: c.contact_id, purpose: "cliente", expires_at: new Date(Date.now() + PORTAL_DAYS * 86_400_000).toISOString(), created_by: m.userId });
  if (error) throw new Error("No hemos podido crear el portal. Vuelve a probar.");
  return { link: `${publicUrl()}/propietario/${token}`, created: true, client: c };
}

/** Envía el enlace del portal al correo del cliente. Sin correo conectado, devuelve el enlace para mandarlo a mano. */
export async function sendClientPortal(m: Membership, id: string) {
  const p = await clientPortal(m, id);
  const to = await clientEmail(m.agency.id, p.client);
  const first = await contactFirst(m.agency.id, p.client);
  const body = `${first ? `Hola, ${first}:` : "Hola:"}\n\nEn este enlace tienes al día todos tus inmuebles con ${m.agency.name}: cobros, incidencias, presupuestos por aprobar e informes mensuales.\n\n${p.link}\n\nEs personal: no lo compartas.\n\nUn saludo,\n${m.agency.name}`;
  const sent = to ? (await sendPlain(m.agency.id, to, `Tu portal de propietario · ${m.agency.name}`, body).catch(() => false)) === true : false;
  return { link: p.link, sent, email: to };
}

async function clientEmail(agencyId: string, c: Client) {
  if (c.email) return c.email;
  if (!c.contact_id) return null;
  const { data } = await db().from("agency_contacts").select("email").eq("agency_id", agencyId).eq("id", c.contact_id).maybeSingle();
  return (data?.email as string | null) ?? null;
}
async function contactFirst(agencyId: string, c: Client) {
  if (c.contact_id) {
    const { data } = await db().from("agency_contacts").select("full_name").eq("agency_id", agencyId).eq("id", c.contact_id).maybeSingle();
    if (data?.full_name) return String(data.full_name).trim().split(/\s+/)[0];
  }
  return c.kind === "persona" ? c.name.trim().split(/\s+/)[0] : null;
}

const I_COLS = "id, asset_id, contract_id, title, description, status, urgency, supplier, cost_estimate, cost_final, payer, created_at, resolved_at";

/** Lo que ve el cliente en su portal: cifras de su cartera, presupuestos por aprobar, cada inmueble este mes e informes. */
export async function clientPortalView(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const { data: l } = await db().from("agency_owner_links").select("id, agency_id, client_id, purpose, views, expires_at, revoked_at, agencies(name, brand_color, logo_url, contact_phone, contact_email)").eq("token", token).maybeSingle();
  if (!l || l.purpose !== "cliente" || !l.client_id) return null;
  const expired = !!l.revoked_at || new Date(l.expires_at) < new Date();
  if (!expired) await db().from("agency_owner_links").update({ views: (l.views ?? 0) + 1, viewed_at: new Date().toISOString() }).eq("agency_id", l.agency_id).eq("id", l.id);
  const agencyId = l.agency_id as string;
  const c = await getClient(agencyId, l.client_id as string);
  const [{ data: us }, ctx, { data: reps }, first] = await Promise.all([
    db().from("agency_assets").select(U_COLS).eq("agency_id", agencyId).eq("client_id", c.id).limit(3000),
    unitContext(agencyId),
    db().from("agency_client_reports").select("period, draft, sent_at").eq("agency_id", agencyId).eq("client_id", c.id).eq("status", "enviado").order("period", { ascending: false }).limit(12),
    contactFirst(agencyId, c),
  ]);
  const units = (us ?? []) as unknown as URow[];
  const ids = units.map((u) => u.id);
  const { data: incs } = ids.length ? await db().from("agency_incidents").select(I_COLS).eq("agency_id", agencyId).in("asset_id", ids).order("created_at", { ascending: false }).limit(200) : { data: [] };
  const label = new Map(units.map((u) => [u.id, u.title || u.address || "Inmueble"]));
  const bIds = [...new Set(units.map((u) => u.building_id).filter((x): x is string => !!x))];
  const { data: bs } = bIds.length ? await db().from("agency_buildings").select("id, name").eq("agency_id", agencyId).in("id", bIds) : { data: [] };
  // Una línea por edificio (con sus unidades) y una por inmueble suelto: este mes.
  const rows: { where: string; tone: string; text: string; amount: number | null }[] = [];
  for (const b of bs ?? []) {
    const s = compute({ name: b.name as string }, units.filter((u) => u.building_id === b.id), ctx.rentals, ctx.impagos).stats;
    rows.push({ where: `${b.name} · ${s.units} ${s.units === 1 ? "unidad" : "unidades"}`, tone: s.unpaid > 0 ? "no" : s.rented === s.units ? "ok" : "warn", text: `${s.rented} de ${s.units} ${s.units === 1 ? "alquilada" : "alquiladas"}${s.unpaid > 0 ? ` · pendiente ${s.unpaid.toLocaleString("es-ES", { minimumFractionDigits: s.unpaid % 1 ? 2 : 0, maximumFractionDigits: 2 })} €` : ""}`, amount: s.rent || null });
  }
  for (const u of units.filter((x) => !x.building_id && !x.parent_id)) {
    const r = ctx.rentals.get(u.id);
    const pend = r?.month ? Math.max(0, r.month.due - r.month.paid) : 0;
    rows.push({ where: label.get(u.id)!, tone: !r ? "" : pend > 0 ? "no" : "ok", text: !r ? (u.operation === "venta" ? "En venta" : "Libre") : pend > 0 ? `Pendiente ${pend.toLocaleString("es-ES")} €` : r.month?.status === "pagado" ? "Cobrado" : "Aún no vence", amount: r?.month?.due ?? r?.rent ?? null });
  }
  const st = statsOf(c, units, ctx);
  const list = (incs ?? []) as (Incident & { asset_id: string; contract_id: string | null; description: string | null; supplier: string | null })[];
  return {
    id: l.id as string, agencyId, clientId: c.id, expired, first, clientName: c.name,
    agency: one(l.agencies as never) as unknown as { name: string; brand_color: string | null; logo_url: string | null; contact_phone: string | null; contact_email: string | null },
    stats: { units: st.units, rented: st.rented, rent: st.rent, unpaid: st.unpaid },
    rows,
    quotes: list.filter((x) => x.status === "aprobacion").map((x) => ({ ...x, where: label.get(x.asset_id) ?? "" })),
    open: list.filter((x) => !["resuelta", "aprobacion", "rechazada"].includes(x.status)).slice(0, 10).map((x) => ({ id: x.id, title: x.title, where: label.get(x.asset_id) ?? "", status: INCIDENT_LABEL[x.status] })),
    reports: (reps ?? []) as { period: string; draft: string | null; sent_at: string | null }[],
  };
}

/** El cliente aprueba o rechaza un presupuesto desde su portal (solo de sus inmuebles). */
export async function clientQuoteDecision(token: string, incidentId: string, approved: boolean, comment: string | null) {
  const v = await clientPortalView(token);
  if (!v || v.expired) throw new Error("Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.");
  const inc = v.quotes.find((x) => x.id === incidentId);
  if (!inc) throw new Error("Ese presupuesto no es de tus inmuebles o ya no espera tu respuesta.");
  const decision = { approved, comment: comment?.trim().slice(0, 600) || null, at: new Date().toISOString(), via: "portal" };
  await db().from("agency_incidents").update({ status: approved ? "aprobada" : "rechazada", owner_decision: decision, updated_at: decision.at }).eq("agency_id", v.agencyId).eq("id", incidentId).eq("status", "aprobacion");
  const body = `${approved ? "Aprobado" : "Rechazado"} por ${v.clientName}: ${inc.title} en ${inc.where}${inc.cost_estimate != null ? ` (${Number(inc.cost_estimate).toLocaleString("es-ES")} €)` : ""}${decision.comment ? `. «${decision.comment}»` : "."}`;
  await db().from("agency_activities").insert({ agency_id: v.agencyId, asset_id: inc.asset_id, kind: "sistema", actor: "sistema", section: "gestion", done_at: decision.at, body });
  await audit({ agencyId: v.agencyId, actor: "sistema", action: "propietario.presupuesto", label: body.slice(0, 200), entity: "incidencia", entityId: incidentId, via: "sistema" });
  await notifyTeam(v.agencyId, inc.asset_id, `incident-${incidentId}-${approved ? "ok" : "ko"}`, `${approved ? "Presupuesto aprobado" : "Presupuesto rechazado"} en ${inc.where}`, body, inc.contract_id ? `/panel/alquileres/${inc.contract_id}` : `/panel/inmuebles/${inc.asset_id}`);
}

/* ------------------------------ Informe mensual del cliente ------------------------------ */

const PERIOD = /^\d{4}-\d{2}-01$/;

/** Prepara (o rehace) el informe de un mes del cliente: cifras y texto por código, sin IA. */
export async function draftClientReport(agency: { id: string; name: string }, clientId: string, period: string, today = new Date()) {
  if (!PERIOD.test(period)) throw new Error("El mes del informe no es válido.");
  const c = await getClient(agency.id, clientId);
  const { data: cur } = await db().from("agency_client_reports").select("id, status").eq("agency_id", agency.id).eq("client_id", c.id).eq("period", period).maybeSingle();
  if (cur?.status === "enviado") throw new Error("El informe de ese mes ya se envió: no se rehace.");
  const { data: as } = await db().from("agency_assets").select("id, parent_id").eq("agency_id", agency.id).eq("client_id", c.id).limit(3000);
  const assetIds = (as ?? []).map((a) => a.id as string);
  const units = (as ?? []).filter((a) => !a.parent_id).length;
  const { data: ks } = assetIds.length ? await db().from("agency_contracts").select(K_COLS).eq("agency_id", agency.id).eq("kind", "alquiler").eq("status", "firmado").in("asset_id", assetIds).limit(1000) : { data: [] };
  const list = (ks ?? []) as unknown as KRow[];
  const kIds = list.map((k) => k.id);
  const [{ data: pays }, { data: ups }, { data: incs }, ppl] = await Promise.all([
    kIds.length ? db().from("agency_rent_payments").select("contract_id, period, amount_due, amount_paid, paid_at").eq("agency_id", agency.id).in("contract_id", kIds).limit(20000) : Promise.resolve({ data: [] }),
    kIds.length ? db().from("agency_rent_updates").select("contract_id, effective_date, old_rent, new_rent, pct, index_name").eq("agency_id", agency.id).in("contract_id", kIds).limit(5000) : Promise.resolve({ data: [] }),
    assetIds.length ? db().from("agency_incidents").select(I_COLS).eq("agency_id", agency.id).in("asset_id", assetIds).limit(2000) : Promise.resolve({ data: [] }),
    people(agency.id, list.map((k) => k.asset_id)),
  ]);
  const perContract = list.map((k) => reportData({
    period, address: where(k), tenant: ppl.get(k.asset_id)?.tenant?.full_name.split(/\s+/)[0] ?? null, contract: k,
    payments: ((pays ?? []) as (Payment & { contract_id: string })[]).filter((p) => p.contract_id === k.id),
    updates: ((ups ?? []) as (RentUpdate & { contract_id: string })[]).filter((u) => u.contract_id === k.id),
    incidents: ((incs ?? []) as (Incident & { asset_id: string; contract_id: string | null })[]).filter((x) => x.contract_id === k.id || (!x.contract_id && x.asset_id === k.asset_id)),
    today,
  }));
  // Las habitaciones cuentan dentro de su piso: la ocupación del informe es por contrato.
  const data = clientReportData({ period, units: Math.max(units, perContract.length), feeType: c.fee_type, feeValue: c.fee_value, perContract });
  const draft = clientReportText(data, agency.name, (await contactFirst(agency.id, c)) ?? null).slice(0, 8000);
  const at = new Date().toISOString();
  const { data: saved, error } = await db().from("agency_client_reports").upsert({ agency_id: agency.id, client_id: c.id, period, data, draft, status: "borrador", updated_at: at }, { onConflict: "client_id,period" }).select("id").maybeSingle();
  if (error) throw new Error("No hemos podido guardar el informe. Vuelve a probar.");
  return { id: (saved?.id as string | undefined) ?? (cur?.id as string | undefined) ?? null, draft, data };
}

async function reportOf(agencyId: string, id: string) {
  const { data: r } = await db().from("agency_client_reports").select("id, client_id, period, status, draft").eq("agency_id", agencyId).eq("id", checkId(id, "el informe")).maybeSingle();
  if (!r) throw new Error("No encontramos el informe. Recarga la ficha del cliente.");
  if (r.status === "enviado") throw new Error("Este informe ya se envió.");
  return r as { id: string; client_id: string; period: string; status: string; draft: string | null };
}

export async function saveClientReport(m: Membership, id: string, draft: string) {
  assertWritable(m.agency);
  const r = await reportOf(m.agency.id, id);
  const d = String(draft ?? "").trim();
  if (d.length < 20) throw new Error("El informe está casi vacío. Escribe el resumen del mes antes de guardarlo.");
  if (d.length > 8000) throw new Error("El informe es demasiado largo: hasta 8.000 caracteres.");
  await db().from("agency_client_reports").update({ draft: d, updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", r.id);
  return { id: r.id, clientId: r.client_id, period: r.period };
}

/** Aprueba y envía el informe al cliente, con el enlace a su portal. Sin correo conectado, queda enviado «a mano». */
export async function sendClientReport(m: Membership, id: string, draft?: string) {
  assertWritable(m.agency);
  if (draft !== undefined) await saveClientReport(m, id, draft);
  const r = await reportOf(m.agency.id, id);
  const p = await clientPortal(m, r.client_id);
  const to = await clientEmail(m.agency.id, p.client);
  const text = `${r.draft ?? ""}\n\nTodo el detalle, en tu portal:\n${p.link}`;
  const ok = to ? (await sendPlain(m.agency.id, to, `Informe de ${monthName(r.period)} · ${m.agency.name}`, text).catch(() => false)) === true : false;
  const at = new Date().toISOString();
  await db().from("agency_client_reports").update({ status: "enviado", approved_by: m.userId, sent_at: at, sent_via: ok ? "correo" : "manual", updated_at: at }).eq("agency_id", m.agency.id).eq("id", r.id);
  return { sent: ok, email: to, text, clientId: r.client_id, period: r.period };
}

/* ------------------------------ Del día 1 al 3: borradores del mes anterior ------------------------------ */

export async function monthlyClientReports(today = new Date()) {
  if (today.getUTCDate() > 3) return 0;
  // aislado: recorre todas las agencias con clientes; cada trabajo va a su agencia
  const { data } = await db().from("agency_clients").select("agency_id").limit(20000);
  const agencies = [...new Set((data ?? []).map((x) => x.agency_id as string))];
  const period = prevMonth(today);
  for (const id of agencies) await enqueue("clients.reports", { period }, { agencyId: id, dedupeKey: `clients.reports:${id}:${period.slice(0, 7)}` });
  return agencies.length;
}

registerJob("clients.reports", async (j) => {
  if (!j.agency_id) return;
  const period = String((j.payload as { period?: string })?.period ?? "");
  const { data: ag } = await db().from("agencies").select("id, name").eq("id", j.agency_id).maybeSingle();
  if (!ag || !PERIOD.test(period)) return;
  // Solo clientes con algún alquiler firmado.
  const { data: ks } = await db().from("agency_contracts").select("asset_id").eq("agency_id", ag.id).eq("kind", "alquiler").eq("status", "firmado").limit(5000);
  const assetIds = [...new Set((ks ?? []).map((k) => k.asset_id as string))];
  if (!assetIds.length) return;
  const { data: as } = await db().from("agency_assets").select("client_id").eq("agency_id", ag.id).in("id", assetIds).not("client_id", "is", null).limit(5000);
  const clients = [...new Set((as ?? []).map((a) => a.client_id as string).filter(Boolean))];
  const { data: done } = await db().from("agency_client_reports").select("client_id").eq("agency_id", ag.id).eq("period", period);
  const have = new Set((done ?? []).map((d) => d.client_id as string));
  let made = 0;
  for (const c of clients) {
    if (have.has(c)) continue;
    if (made >= 200) break; // sin IA: barato, pero acotado por agencia y día
    try { await draftClientReport(ag, c, period); made++; } catch (e) { console.error("informe cliente", c, e); }
  }
  if (made) await notifyTeam(ag.id, null, `client-reports-${period}`, `Informes de ${monthName(period)} listos para revisar`, `${made} informe${made === 1 ? "" : "s"} de cliente preparado${made === 1 ? "" : "s"}. Revísalos y envíalos desde la ficha de cada cliente.`, "/panel/clientes");
});

export { monthOf, prevMonth };

/** Para el selector «Persona de contacto». */
export async function contactOptions(agencyId: string) {
  const { data } = await db().from("agency_contacts").select("id, full_name, email, phone").eq("agency_id", agencyId).order("full_name").limit(1000);
  return (data ?? []) as { id: string; full_name: string; email: string | null; phone: string | null }[];
}

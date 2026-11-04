import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Membership } from "./service";
import { matchAll, score, tokens } from "./search-core";

const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const OP: Record<string, string> = { venta: "venta", alquiler: "alquiler", alquiler_temporada: "alquiler de temporada" };
const KIND: Record<string, string> = { comprador: "comprar compra comprador", inquilino: "alquilar alquiler inquilino", propietario: "captacion propietario vender" };

export type AssetHit = { id: string; title: string | null; address: string | null; ref_catastral: string | null; zone: string | null; contacts: string[] };
export type ContactHit = { id: string; full_name: string; email: string | null; phone: string | null; roles: string[]; context: string | null };
export type LeadHit = { id: string; kind: string; status: string; contact: { id: string; name: string } | null; zone: string | null; needs: string | null; asset: string | null };

/** Ids de los inmuebles que coinciden (dirección, título, referencias, barrio, distrito o contactos vinculados). */
export async function searchAssetIds(agencyId: string, q: string): Promise<{ ids: string[]; hits: AssetHit[] }> {
  const ts = tokens(q);
  const db = createAdminClient();
  const cols = "id, title, address, ref_catastral, external_ref, floor, door, operation, listing_title:listing->es->>title";
  const withZone = async () => {
    const r = await db.from("agency_assets").select(`${cols}, reports(zona:sections->zona)`).eq("agency_id", agencyId).limit(5000);
    if (!r.error) return r;
    console.error("search assets zone", r.error.message); // sin barrio, pero la búsqueda sigue
    return db.from("agency_assets").select(cols).eq("agency_id", agencyId).limit(5000);
  };
  const [{ data: assets }, { data: links }] = await Promise.all([
    withZone(),
    db.from("agency_asset_contacts").select("asset_id, agency_contacts(full_name, email, phone)").eq("agency_id", agencyId).limit(20000),
  ]);
  const people = new Map<string, string[]>();
  for (const l of links ?? []) {
    const c = one(l.agency_contacts) as { full_name: string; email: string | null; phone: string | null } | null;
    if (c) people.set(l.asset_id, [...(people.get(l.asset_id) ?? []), [c.full_name, c.email, c.phone].filter(Boolean).join(" ")]);
  }
  const hits: (AssetHit & { s: number })[] = [];
  for (const a of assets ?? []) {
    const z = (one((a as { reports?: unknown }).reports) as { zona?: { barri?: string | null; district?: string | null } | null } | null)?.zona ?? null;
    const zone = [z?.barri, z?.district].filter(Boolean).join(", ") || null;
    const who = people.get(a.id) ?? [];
    if (!matchAll([a.title, a.address, a.ref_catastral, a.external_ref, a.floor && `planta ${a.floor}`, a.door, OP[a.operation ?? ""], a.listing_title, zone, ...who], ts)) continue;
    hits.push({ id: a.id, title: a.title, address: a.address, ref_catastral: a.ref_catastral, zone, contacts: who.map((x) => x.split(" ").slice(0, 3).join(" ")), s: score(a.title || a.address, ts) });
  }
  hits.sort((x, y) => y.s - x.s);
  return { ids: hits.map((h) => h.id), hits };
}

/** Ids de los contactos que coinciden (nombre, email, teléfono, notas, inmuebles vinculados y zona que buscan). */
export async function searchContactIds(agencyId: string, q: string): Promise<{ ids: string[]; hits: ContactHit[] }> {
  const ts = tokens(q);
  const db = createAdminClient();
  const [{ data: contacts }, { data: links }, { data: leads }] = await Promise.all([
    db.from("agency_contacts").select("id, full_name, email, phone, roles, notes, address").eq("agency_id", agencyId).limit(10000),
    db.from("agency_asset_contacts").select("contact_id, agency_assets(address, title)").eq("agency_id", agencyId).limit(20000),
    db.from("agency_leads").select("contact_id, zone, needs").eq("agency_id", agencyId).limit(20000),
  ]);
  const extra = new Map<string, string[]>();
  const add = (id: string, s: string | null | undefined) => { if (s) extra.set(id, [...(extra.get(id) ?? []), s]); };
  for (const l of links ?? []) { const a = one(l.agency_assets) as { address: string | null; title: string | null } | null; add(l.contact_id, a?.title || a?.address); }
  for (const l of leads ?? []) { add(l.contact_id, l.zone); add(l.contact_id, l.needs); }
  const hits: (ContactHit & { s: number })[] = [];
  for (const c of contacts ?? []) {
    const ex = extra.get(c.id) ?? [];
    if (!matchAll([c.full_name, c.email, c.phone, c.notes, c.address, ...(c.roles ?? []), ...ex], ts)) continue;
    const ctx = ex.find((x) => matchAll([x], ts)) ?? null;
    hits.push({ id: c.id, full_name: c.full_name, email: c.email, phone: c.phone, roles: c.roles ?? [], context: ctx && ctx.length > 80 ? `${ctx.slice(0, 79)}…` : ctx, s: score(c.full_name, ts) });
  }
  hits.sort((x, y) => y.s - x.s);
  return { ids: hits.map((h) => h.id), hits };
}

/** Ids de las oportunidades que coinciden (contacto, zona, necesidades, inmueble y tipo). */
export async function searchLeadIds(agencyId: string, q: string): Promise<{ ids: string[]; hits: LeadHit[] }> {
  const ts = tokens(q);
  const { data } = await createAdminClient().from("agency_leads").select("id, kind, status, zone, needs, source, lost_reason, agency_contacts(id, full_name, email, phone), agency_assets(address, title)").eq("agency_id", agencyId).order("updated_at", { ascending: false }).limit(10000);
  const hits: (LeadHit & { s: number })[] = [];
  for (const l of data ?? []) {
    const c = one(l.agency_contacts) as { id: string; full_name: string; email: string | null; phone: string | null } | null;
    const a = one(l.agency_assets) as { address: string | null; title: string | null } | null;
    if (!matchAll([c?.full_name, c?.email, c?.phone, l.zone, l.needs, l.source, l.lost_reason, a?.title, a?.address, KIND[l.kind]], ts)) continue;
    hits.push({ id: l.id, kind: l.kind, status: l.status, contact: c ? { id: c.id, name: c.full_name } : null, zone: l.zone, needs: l.needs && l.needs.length > 90 ? `${l.needs.slice(0, 89)}…` : l.needs, asset: a?.title || a?.address || null, s: score(c?.full_name, ts) + score(l.zone, ts) });
  }
  hits.sort((x, y) => y.s - x.s);
  return { ids: hits.map((h) => h.id), hits };
}

/** Búsqueda global (barra superior). */
export async function searchAll(m: Membership, q: string, limit = 6) {
  const [a, c, l] = await Promise.all([searchAssetIds(m.agency.id, q), searchContactIds(m.agency.id, q), searchLeadIds(m.agency.id, q)]);
  return {
    assets: { total: a.hits.length, items: a.hits.slice(0, limit) },
    contacts: { total: c.hits.length, items: c.hits.slice(0, limit) },
    leads: { total: l.hits.length, items: l.hits.slice(0, limit) },
  };
}

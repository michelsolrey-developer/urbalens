import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertWritable, canManage, type Membership } from "./service";
import { ceeLetterFrom } from "./automations";
import type { AgencyDoc } from "./alerts";
import type { ReportSections } from "@/lib/report/types";
import { BUCKET } from "./files-core";
import { open, seal } from "@/lib/secret-box";

const PURPOSE = "portal-credentials";

/** Claves de un portal para usarlas en el servidor (al publicar). Nunca se envían al navegador. */
export async function portalCredentials(agencyId: string, portal: PortalId): Promise<Partial<Record<CredField, string>> | null> {
  const { data } = await createAdminClient().from("agency_portals").select("credentials").eq("agency_id", agencyId).eq("portal", portal).maybeSingle();
  return data?.credentials ? open<Partial<Record<CredField, string>>>(data.credentials, PURPOSE) : null;
}
import { assetPortals, CRED_FIELDS, FEATURES, isConnected, normalizeChoice, MARKET_STATUS, maskSecret, OFF_MARKET, PORTALS, PROPERTY_TYPES, portalMissing, postcodeFrom, suggestType, type CredField, type PortalAsset, type PortalId, type PortalPhoto, type PortalPlace } from "./portals-core";

/* ------------------------------ Datos del anuncio ------------------------------ */

export const PortalData = z.object({
  property_type: z.enum(Object.keys(PROPERTY_TYPES) as [keyof typeof PROPERTY_TYPES, ...(keyof typeof PROPERTY_TYPES)[]]).nullable(),
  bedrooms: z.number().int().min(0).max(50).nullable(),
  bathrooms: z.number().int().min(0).max(50).nullable(),
  postcode: z.string().regex(/^\d{5}$/, "El código postal tiene 5 cifras.").nullable(),
  features: z.array(z.enum(Object.keys(FEATURES) as [keyof typeof FEATURES, ...(keyof typeof FEATURES)[]])).max(20),
  market_status: z.enum(Object.keys(MARKET_STATUS) as [keyof typeof MARKET_STATUS, ...(keyof typeof MARKET_STATUS)[]]),
  publish_portals: z.boolean(),
  // Portales elegidos; null = todos los conectados.
  portals: z.array(z.enum(["fotocasa", "pisoscom", "yaencontre", "kyero", "thinkspain"])).max(10).nullable().optional(),
});

export async function savePortalData(m: Membership, assetId: string, input: z.infer<typeof PortalData>) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const now = new Date().toISOString();
  const { portals: chosen, ...rest } = input;
  const portals = chosen === undefined ? undefined : chosen === null ? null : normalizeChoice(chosen, await connectedPortals(m.agency.id));
  const { error } = await db.from("agency_assets").update({ ...rest, ...(portals !== undefined ? { portals } : {}), portals_updated_at: now, updated_at: now }).eq("id", assetId).eq("agency_id", m.agency.id);
  if (error) throw new Error("No se pudo guardar.");
  if (input.publish_portals || OFF_MARKET.includes(input.market_status)) {
    await db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: assetId, kind: "sistema", actor: "persona", section: "anuncio", body: input.publish_portals && !OFF_MARKET.includes(input.market_status) ? "Marcado para publicar en portales." : `Estado comercial: ${MARKET_STATUS[input.market_status].es.toLowerCase()}; sale de los portales.`, done_at: now, created_by: m.userId });
  }
}

/** Lo que ya sabemos y sirve para rellenar los datos del anuncio (Catastro, certificado energético, dirección). */
export async function portalContext(agencyId: string, assetId: string) {
  const db = createAdminClient();
  const { data: a } = await db.from("agency_assets").select("id, address, floor, property_id, report_id").eq("agency_id", agencyId).eq("id", assetId).single();
  const [{ data: prop }, { data: rep }, { data: docs }, { count: photos }] = await Promise.all([
    a?.property_id ? db.from("properties").select("address, municipality, province, use, built_m2, lat, lon").eq("id", a.property_id).maybeSingle() : Promise.resolve({ data: null }),
    a?.report_id ? db.from("reports").select("sections").eq("id", a.report_id).maybeSingle() : Promise.resolve({ data: null }),
    db.from("agency_documents").select("kind, issued_at, expires_at, created_at, extracted").eq("agency_id", agencyId).eq("asset_id", assetId),
    db.from("agency_files").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("asset_id", assetId).eq("category", "foto").neq("status", "pendiente"),
  ]);
  const sections = (rep?.sections ?? null) as ReportSections | null;
  const cee = ceeLetterFrom((docs ?? []) as AgencyDoc[], sections?.edificio?.find((c) => c.id === "cee")?.detail);
  return {
    suggested: { property_type: suggestType(a?.floor, prop?.use), postcode: postcodeFrom(a?.address) ?? postcodeFrom(prop?.address) },
    place: { town: prop?.municipality ?? null, province: prop?.province ?? null, area: sections?.zona?.barri ?? null, lat: prop?.lat ?? null, lon: prop?.lon ?? null, builtM2: prop?.built_m2 ? Number(prop.built_m2) : null, energy: cee } as PortalPlace,
    photos: photos ?? 0,
  };
}

/* ------------------------------ Feed de la agencia ------------------------------ */

const newToken = () => randomBytes(18).toString("base64url");

/** Código secreto del feed de la agencia (se crea la primera vez). */
export async function ensureFeedToken(m: Membership, regenerate = false): Promise<string> {
  const db = createAdminClient();
  if (!regenerate) {
    const { data } = await db.from("agencies").select("feed_token").eq("id", m.agency.id).single();
    if (data?.feed_token) return data.feed_token as string;
  }
  if (!canManage(m)) throw new Error("Solo los administradores pueden crear o cambiar el enlace del feed.");
  const token = newToken();
  await db.from("agencies").update({ feed_token: token }).eq("id", m.agency.id);
  return token;
}

const ASSET_COLS = "id, external_ref, title, address, operation, price, m2, floor, property_type, bedrooms, bathrooms, postcode, features, market_status, publish_portals, portals, updated_at, portals_updated_at, listing, property_id, report_id";

type Row = PortalAsset & { portals_updated_at: string | null; property_id: string | null; report_id: string | null };

/** Inmuebles de la agencia marcados para portales, con lo que falta a cada uno. */
export async function portalAssets(agencyId: string) {
  const db = createAdminClient();
  const { data } = await db.from("agency_assets").select(ASSET_COLS).eq("agency_id", agencyId).eq("publish_portals", true).neq("stage", "captacion").order("updated_at", { ascending: false }).limit(2000);
  const rows = (data ?? []) as unknown as Row[];
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const propIds = rows.map((r) => r.property_id).filter((x): x is string => !!x);
  const repIds = rows.map((r) => r.report_id).filter((x): x is string => !!x);
  const [{ data: files }, { data: props }, { data: reps }, { data: docs }] = await Promise.all([
    db.from("agency_files").select("id, asset_id, sort_order, created_at, updated_at, mime, room").eq("agency_id", agencyId).in("asset_id", ids).eq("category", "foto").neq("status", "pendiente").order("sort_order").order("created_at"),
    propIds.length ? db.from("properties").select("id, municipality, province, built_m2, lat, lon").in("id", propIds) : Promise.resolve({ data: [] as never[] }),
    repIds.length ? db.from("reports").select("id, sections").in("id", repIds) : Promise.resolve({ data: [] as never[] }),
    db.from("agency_documents").select("asset_id, kind, issued_at, expires_at, created_at, extracted").eq("agency_id", agencyId).in("asset_id", ids).eq("kind", "cee"),
  ]);
  const propBy = new Map((props ?? []).map((p: { id: string }) => [p.id, p as { id: string; municipality: string | null; province: string | null; built_m2: number | null; lat: number | null; lon: number | null }]));
  const repBy = new Map((reps ?? []).map((r: { id: string; sections: unknown }) => [r.id, r.sections as ReportSections | null]));
  return rows.map((a) => {
    const photos = (files ?? []).filter((f) => f.asset_id === a.id && String(f.mime).startsWith("image/"));
    const p = a.property_id ? propBy.get(a.property_id) : undefined;
    const s = a.report_id ? repBy.get(a.report_id) ?? null : null;
    const cee = ceeLetterFrom(((docs ?? []) as (AgencyDoc & { asset_id: string })[]).filter((d) => d.asset_id === a.id), s?.edificio?.find((c) => c.id === "cee")?.detail);
    const place: PortalPlace = { town: p?.municipality ?? null, province: p?.province ?? null, area: s?.zona?.barri ?? null, lat: p?.lat ?? null, lon: p?.lon ?? null, builtM2: p?.built_m2 ? Number(p.built_m2) : null, energy: cee };
    // La fecha de cambio incluye las fotos: Kyero solo actualiza un inmueble si cambia su fecha.
    const changedAt = [a.updated_at, a.portals_updated_at, a.listing?.approved_at, ...photos.map((f) => f.updated_at as string)].filter(Boolean).sort().at(-1) as string;
    return { a, place, photos: photos.map((f) => ({ id: f.id as string, title: (f.room as string | null) ?? null })) as PortalPhoto[], changedAt, missing: portalMissing(a, photos.length) };
  });
}

/** Agencia del feed a partir del código secreto. */
export async function agencyByFeedToken(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const { data } = await createAdminClient().from("agencies").select("id, name, plan, trial_ends_at").eq("feed_token", token).maybeSingle();
  return data;
}

/** Enlace firmado (1 hora) a una foto publicable del feed de esa agencia. */
export async function feedPhotoUrl(agencyId: string, fileId: string): Promise<string | null> {
  if (!/^[0-9a-f-]{36}$/i.test(fileId)) return null;
  const db = createAdminClient();
  const { data: f } = await db.from("agency_files").select("path, asset_id, category, mime").eq("id", fileId).eq("agency_id", agencyId).maybeSingle();
  if (!f || f.category !== "foto" || !String(f.mime).startsWith("image/")) return null;
  // Solo fotos de inmuebles que la agencia publica en portales.
  const { data: a } = await db.from("agency_assets").select("publish_portals, market_status").eq("agency_id", agencyId).eq("id", f.asset_id).maybeSingle();
  if (!a?.publish_portals || OFF_MARKET.includes(a.market_status)) return null;
  const { data: s } = await db.storage.from(BUCKET).createSignedUrl(f.path as string, 3600);
  return s?.signedUrl ?? null;
}

/* ------------------------------ Conexión con cada portal ------------------------------ */

export type PortalConnection = { portal: PortalId; status: "pendiente" | "solicitado" | "activo" | "pausado"; hasCredentials: boolean; saved: Partial<Record<CredField, string>>; updated_at: string | null; notes: string | null };

export async function portalConnections(agencyId: string): Promise<PortalConnection[]> {
  const { data } = await createAdminClient().from("agency_portals").select("portal, status, credentials, notes, updated_at").eq("agency_id", agencyId);
  const by = new Map((data ?? []).map((r) => [r.portal as PortalId, r]));
  return (Object.keys(PORTALS) as PortalId[]).map((p) => {
    const r = by.get(p);
    // Las claves nunca salen del servidor: solo qué campos hay y, enmascarado, lo justo para reconocerlos.
    const creds = (r?.credentials ? open<Partial<Record<CredField, string>>>(r.credentials, PURPOSE) ?? {} : {}) as Partial<Record<CredField, string>>;
    const saved = Object.fromEntries(Object.entries(creds).filter(([, v]) => v).map(([k, v]) => [k, CRED_FIELDS[k as CredField]?.secret ? maskSecret(String(v)) : String(v)])) as Partial<Record<CredField, string>>;
    return { portal: p, status: (r?.status ?? "pendiente") as PortalConnection["status"], hasCredentials: Object.keys(saved).length > 0, saved, updated_at: (r?.updated_at as string | null) ?? null, notes: (r?.notes as string | null) ?? null };
  });
}

export async function savePortalConnection(m: Membership, portal: PortalId, patch: { status?: PortalConnection["status"]; credentials?: Record<string, string> | null; notes?: string | null }) {
  if (!canManage(m)) throw new Error("Solo los administradores pueden conectar portales.");
  assertWritable(m.agency);
  const db = createAdminClient();
  const row: Record<string, unknown> = { agency_id: m.agency.id, portal, updated_at: new Date().toISOString(), updated_by: m.userId };
  if (patch.status) row.status = patch.status;
  // Las claves se guardan cifradas (solo el servidor puede leerlas).
  if (patch.credentials !== undefined) row.credentials = patch.credentials ? seal(patch.credentials, PURPOSE) : null;
  if (patch.notes !== undefined) row.notes = patch.notes;
  const { error } = await db.from("agency_portals").upsert(row, { onConflict: "agency_id,portal" });
  if (error) throw new Error("No se pudo guardar.");
}

/** Publicar o quitar un inmueble de los portales desde la lista (un clic). */
export async function setPublish(m: Membership, assetId: string, on: boolean) {
  assertWritable(m.agency);
  const now = new Date().toISOString();
  const db = createAdminClient();
  if (on) {
    const { data: a } = await db.from("agency_assets").select("stage").eq("id", assetId).eq("agency_id", m.agency.id).maybeSingle();
    if (a?.stage === "captacion") throw new Error("Este inmueble está en captación: márcalo como encargo firmado antes de publicarlo.");
  }
  const { data, error } = await db.from("agency_assets").update({ publish_portals: on, portals_updated_at: now, updated_at: now }).eq("id", assetId).eq("agency_id", m.agency.id).select("id").maybeSingle();
  if (error || !data) throw new Error("No se pudo guardar.");
  await db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: assetId, kind: "sistema", actor: "persona", section: "anuncio", body: on ? "Marcado para publicar en portales." : "Quitado de los portales.", done_at: now, created_by: m.userId });
}

/** Resumen para Ajustes: portales conectados, inmuebles en portales y si hay feed. */
export async function portalSummary(agencyId: string) {
  const db = createAdminClient();
  const [{ data: ag }, { data: conns }, { count }] = await Promise.all([
    db.from("agencies").select("feed_token").eq("id", agencyId).single(),
    db.from("agency_portals").select("portal, status, credentials").eq("agency_id", agencyId),
    db.from("agency_assets").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).eq("publish_portals", true),
  ]);
  const connected = (conns ?? []).filter((c) => c.status === "activo" || (c.credentials && Object.keys(c.credentials as object).length)).length;
  return { feed: !!ag?.feed_token, connected, total: Object.keys(PORTALS).length, published: count ?? 0 };
}

/** Portales conectados de la agencia (los que pueden recibir inmuebles). */
export async function connectedPortals(agencyId: string): Promise<PortalId[]> {
  const [{ data: ag }, conns] = await Promise.all([
    createAdminClient().from("agencies").select("feed_token").eq("id", agencyId).single(),
    portalConnections(agencyId),
  ]);
  return conns.filter((c) => isConnected(c, !!ag?.feed_token)).map((c) => c.portal);
}

/** Inmuebles listos para el feed de un portal concreto (elegido para ese portal y completo). */
export async function feedItems(agencyId: string, portal: PortalId) {
  const connected = await connectedPortals(agencyId);
  if (!connected.includes(portal)) return [];
  return (await portalAssets(agencyId)).filter((x) => !x.missing.length && assetPortals(x.a.portals, connected).includes(portal));
}

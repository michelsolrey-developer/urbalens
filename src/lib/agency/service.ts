import { lredirect } from "@/i18n/server";
import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createReport, friendlyError } from "@/lib/report/build";
import { crossCheck, extractDocument, type DocKind as AiDocKind } from "@/lib/ai/documents";
import type { ReportSections } from "@/lib/report/types";
import { agencyAccess, newAssetsCount, TRIAL_ASSETS, trialEnd } from "@/lib/accounts-core";
import { isSensitiveDoc } from "./activity";
import type { Role } from "./roles-core";
import { representationAlerts } from "./representation-core";
import { claimAccountType, getAccountType, AGENCY_ONLY } from "@/lib/accounts";
import { computeAlerts, DOC_LABEL, docDates, worstLevel, type AgencyDoc, type Alert, type ContractLite, type DocKind, type Operation } from "./alerts";
import { REJECT_ALERT_DAYS, REJECT_PREFIX, rejectionAlerts, rejectionBody, verifyDocument, type Verdict } from "./doc-verify";

export type Agency = { id: string; name: string; slug: string | null; brand_color: string; logo_url: string | null; contact_email: string | null; contact_phone: string | null; website: string | null; plan: string; trial_ends_at: string | null; legal_name: string | null; tax_id: string | null };
export type { Role } from "./roles-core";
export type Membership = { agency: Agency; role: Role; userId: string; email: string | null };

export const AGENCY_COLS = "id, name, slug, brand_color, logo_url, contact_email, contact_phone, website, plan, trial_ends_at, legal_name, tax_id";

/* ------------------------------ Sesión y pertenencia ------------------------------ */

/** Una sola consulta por petición aunque layout y página la pidan. */
export const currentUser = cache(async function currentUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
});

export const getMembership = cache(async function getMembership(userId: string, email: string | null = null): Promise<Membership | null> {
  const db = createAdminClient();
  // aislado: busca la agencia de la propia persona (user_id)
  const { data } = await db.from("agency_members").select(`role, agencies(${AGENCY_COLS})`).eq("user_id", userId).order("created_at").limit(1).maybeSingle();
  const agency = (Array.isArray(data?.agencies) ? data?.agencies[0] : data?.agencies) as Agency | undefined;
  return data && agency ? { agency, role: data.role as Role, userId, email } : null;
});

/** Para páginas del panel: sin sesión → login; sin agencia → alta. */
export async function requireMembership(next = "/panel"): Promise<Membership> {
  const user = await currentUser();
  if (!user) return lredirect(`/login?tipo=agencia&next=${encodeURIComponent(next)}`);
  // La plataforma de gestión es solo para cuentas de agencia.
  if ((await getAccountType(user.id)) === "particular") return lredirect("/cuenta?aviso=particular");
  const m = await getMembership(user.id, user.email ?? null);
  if (!m) return lredirect("/panel/alta");
  return m;
}

export const canManage = (m: Membership) => m.role === "owner" || m.role === "admin";

export const TRIAL_OVER = "La prueba gratuita de tu agencia ha terminado: el panel está en solo lectura. Elige un plan para seguir trabajando.";

/** Las escrituras se bloquean cuando la prueba ha caducado (solo lectura). */
export function assertWritable(agency: Pick<Agency, "plan" | "trial_ends_at">) {
  if (!agencyAccess(agency).writable) throw new Error(TRIAL_OVER);
}

/* ------------------------------ Agencia ------------------------------ */

export function slugify(s: string) {
  return s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "agencia";
}

export const HEX = /^#[0-9a-f]{6}$/i;

/** Alta en autoservicio: la agencia empieza con la prueba gratuita (30 días, hasta 10 activos). */
export async function createAgency(userId: string, input: { name: string; brand_color?: string; logo_url?: string | null; contact_email?: string | null; contact_phone?: string | null; website?: string | null }) {
  const db = createAdminClient();
  const base = slugify(input.name);
  let slug = base;
  for (let i = 2; i < 50; i++) {
    const { data } = await db.from("agencies").select("id").eq("slug", slug).maybeSingle();
    if (!data) break;
    slug = `${base}-${i}`;
  }
  const { data: agency, error } = await db.from("agencies").insert({
    name: input.name, slug, brand_color: input.brand_color && HEX.test(input.brand_color) ? input.brand_color : "#0F5B57",
    logo_url: input.logo_url || null, contact_email: input.contact_email || null, contact_phone: input.contact_phone || null, website: input.website || null, created_by: userId,
    plan: "prueba", trial_ends_at: trialEnd(),
  }).select("id").single();
  if (error) throw new Error(error.message);
  const { error: e2 } = await db.from("agency_members").insert({ agency_id: agency.id, user_id: userId, role: "owner" });
  if (e2) throw new Error(e2.message);
  return agency.id as string;
}

/* ------------------------------ Cartera ------------------------------ */

export type AssetInput = { external_ref?: string | null; address?: string | null; ref_catastral?: string | null; floor?: string | null; door?: string | null; operation?: Operation | null; price?: number | null; m2?: number | null; title?: string | null };

const OPS: Operation[] = ["venta", "alquiler", "alquiler_temporada"];
export function normalizeOperation(v: unknown): Operation {
  const s = String(v ?? "").toLowerCase();
  if (/temp/.test(s)) return "alquiler_temporada";
  if (/alq|llog|rent|lease/.test(s)) return "alquiler";
  return OPS.includes(s as Operation) ? (s as Operation) : "venta";
}

export async function addAssets(agencyId: string, rows: AssetInput[], opts: { source: string; agentId: string | null }) {
  const db = createAdminClient();
  const { data: ag } = await db.from("agencies").select("plan, trial_ends_at").eq("id", agencyId).single();
  const access = agencyAccess({ plan: ag?.plan ?? "piloto", trial_ends_at: ag?.trial_ends_at ?? null });
  if (!access.writable) throw new Error(TRIAL_OVER);
  if (access.assetLimit !== null) {
    const refs = rows.map((r) => r.external_ref?.trim()).filter((x): x is string => !!x);
    const [{ count }, { data: existing }] = await Promise.all([
      db.from("agency_assets").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).is("parent_id", null),
      refs.length ? db.from("agency_assets").select("external_ref").eq("agency_id", agencyId).in("external_ref", refs) : Promise.resolve({ data: [] as { external_ref: string | null }[] }),
    ]);
    const incoming = newAssetsCount(rows, new Set((existing ?? []).map((e) => e.external_ref as string)));
    const free = access.assetLimit - (count ?? 0);
    if (incoming > free) {
      throw new Error(free > 0
        ? `Tu plan permite ${access.assetLimit} inmuebles activos y te quedan ${free}. Da de baja alguno o elige un plan mayor.`
        : `Has llegado al máximo de ${access.assetLimit} inmuebles activos de tu plan${access.plan === "prueba" ? ` de prueba (${TRIAL_ASSETS})` : ""}. Da de baja alguno o elige un plan mayor.`);
    }
  }
  const clean = rows
    .map((r) => ({
      agency_id: agencyId,
      external_ref: r.external_ref?.trim() || null,
      address: r.address?.trim() || null,
      ref_catastral: r.ref_catastral?.replace(/\s/g, "").toUpperCase() || null,
      floor: r.floor?.trim() || null,
      door: r.door?.trim() || null,
      operation: normalizeOperation(r.operation),
      price: r.price && r.price > 0 ? r.price : null,
      m2: r.m2 && r.m2 > 0 ? r.m2 : null,
      title: r.title?.trim() || null,
      source: opts.source,
      agent_id: opts.agentId,
      report_status: "pendiente",
      updated_at: new Date().toISOString(),
    }))
    .filter((r) => r.address || r.ref_catastral);
  // Duplicados: la misma referencia catastral ya está en la cartera (y no es una actualización por external_ref).
  const rcs = [...new Set(clean.map((r) => r.ref_catastral).filter((x): x is string => !!x))];
  const { data: known } = rcs.length ? await db.from("agency_assets").select("ref_catastral, external_ref").eq("agency_id", agencyId).in("ref_catastral", rcs) : { data: [] as { ref_catastral: string | null; external_ref: string | null }[] };
  const knownRc = new Map((known ?? []).map((k) => [k.ref_catastral as string, k.external_ref as string | null]));
  const deduped = clean.filter((r) => !r.ref_catastral || !knownRc.has(r.ref_catastral) || (r.external_ref && knownRc.get(r.ref_catastral) === r.external_ref));
  const duplicates = clean.length - deduped.length;
  const withRef = deduped.filter((r) => r.external_ref);
  const noRef = deduped.filter((r) => !r.external_ref);
  const ids: string[] = [];
  if (withRef.length) {
    const { data, error } = await db.from("agency_assets").upsert(withRef, { onConflict: "agency_id,external_ref" }).select("id");
    if (error) throw new Error(error.message);
    ids.push(...(data ?? []).map((d) => d.id as string));
  }
  if (noRef.length) {
    // aislado: cada inmueble importado lleva agency_id: agencyId (ver arriba)
    const { data, error } = await db.from("agency_assets").insert(noRef).select("id");
    if (error) throw new Error(error.message);
    ids.push(...(data ?? []).map((d) => d.id as string));
  }
  // Registro automático de lo que entra solo desde el CRM (no necesita revisión).
  if (ids.length && opts.source !== "manual") {
    const origin = opts.source === "feed" ? "el feed XML del CRM" : opts.source === "api" ? "la API del CRM" : opts.source === "csv" ? "la importación CSV" : "el asistente";
    const at = new Date().toISOString();
    await db.from("agency_activities").insert(ids.map((id) => ({ agency_id: agencyId, asset_id: id, kind: "sistema", actor: "sistema", section: "importacion", body: `Alta o actualización desde ${origin}.`, done_at: at, created_by: opts.agentId })));
  }
  return { ids, skipped: rows.length - clean.length, duplicates };
}

/** Genera los informes pendientes de una agencia, de pocos en pocos para no pasar del tiempo de la función. */
export async function processPending(agencyId: string, limit = 3) {
  const db = createAdminClient();
  const { data: ag } = await db.from("agencies").select("plan, trial_ends_at").eq("id", agencyId).single();
  if (ag && !agencyAccess(ag).writable) return { done: [], remaining: 0 };
  // Si una función murió a mitad, su inmueble vuelve a la cola a los 10 minutos.
  await db.from("agency_assets").update({ report_status: "pendiente" }).eq("agency_id", agencyId).eq("report_status", "generando").lt("updated_at", new Date(Date.now() - 600_000).toISOString());
  const { data: pending } = await db.from("agency_assets").select("id, address, ref_catastral, floor, door, operation, price, m2, agent_id").eq("agency_id", agencyId).eq("report_status", "pendiente").order("created_at").limit(limit);
  const done: { id: string; ok: boolean; error?: string }[] = [];
  for (const a of pending ?? []) {
    await db.from("agency_assets").update({ report_status: "generando", updated_at: new Date().toISOString() }).eq("agency_id", agencyId).eq("id", a.id);
    try {
      const r = await createReport({
        query: (a.ref_catastral || a.address) as string,
        floor: a.floor ?? undefined, door: a.door ?? undefined,
        price: a.price ? Number(a.price) : undefined, advertisedM2: a.m2 ? Number(a.m2) : undefined,
        kind: a.operation === "venta" ? "compra" : "alquiler",
      }, a.agent_id);
      const { data: rep } = await db.from("reports").select("property_id").eq("id", r.id).single();
      await db.from("agency_assets").update({ report_id: r.id, property_id: rep?.property_id ?? null, report_status: "listo", report_error: null, updated_at: new Date().toISOString() }).eq("agency_id", agencyId).eq("id", a.id);
      await db.from("agency_activities").insert({ agency_id: agencyId, asset_id: a.id, kind: "sistema", actor: "ia", section: "informe", body: "Informe generado cruzando las fuentes oficiales.", done_at: new Date().toISOString(), created_by: a.agent_id });
      done.push({ id: a.id, ok: true });
    } catch (e) {
      await db.from("agency_assets").update({ report_status: "error", report_error: friendlyError(e), updated_at: new Date().toISOString() }).eq("agency_id", agencyId).eq("id", a.id);
      done.push({ id: a.id, ok: false, error: friendlyError(e) });
    }
    await recomputeAlerts(a.id);
  }
  const { count } = await db.from("agency_assets").select("id", { count: "exact", head: true }).eq("agency_id", agencyId).in("report_status", ["pendiente", "generando"]);
  return { done, remaining: count ?? 0 };
}

export async function recomputeAlerts(assetId: string) {
  const db = createAdminClient();
  // aislado: lee la agencia del propio inmueble; todo lo que sigue se filtra por ella
  const { data: a } = await db.from("agency_assets").select("id, agency_id, operation, report_id, report_status").eq("id", assetId).single();
  if (!a) return;
  const [{ data: docs }, report, { data: contracts }] = await Promise.all([
    db.from("agency_documents").select("kind, issued_at, expires_at, created_at, extracted, checks").eq("agency_id", a.agency_id).eq("asset_id", assetId),
    a.report_id ? db.from("reports").select("sections").eq("id", a.report_id).single().then((r) => r.data) : Promise.resolve(null),
    db.from("agency_contracts").select("kind, status, start_date, end_date, data").eq("agency_id", a.agency_id).eq("asset_id", assetId),
  ]);
  const [{ data: powers }, { data: procedures }, { data: rejections }] = await Promise.all([
    db.from("agency_powers").select("status, expires_at").eq("agency_id", a.agency_id).eq("asset_id", assetId),
    db.from("agency_procedures").select("kind, status, submitted_at").eq("agency_id", a.agency_id).eq("asset_id", assetId),
    db.from("agency_activities").select("body, created_at").eq("agency_id", a.agency_id).eq("asset_id", assetId).eq("section", "documentacion").like("body", "Documento rechazado%").gte("created_at", new Date(Date.now() - REJECT_ALERT_DAYS * 86_400_000).toISOString()),
  ]);
  const alerts = computeAlerts({ operation: a.operation as Operation, docs: (docs ?? []) as AgencyDoc[], report: report as { sections: ReportSections } | null, reportStatus: a.report_status, contracts: (contracts ?? []) as ContractLite[] });
  alerts.push(...(rejectionAlerts((rejections ?? []) as { body: string; created_at: string }[], (docs ?? []) as { kind: string; created_at: string }[], DOC_LABEL) as Alert[]));
  alerts.push(...representationAlerts({ powers: powers ?? [], procedures: (procedures ?? []) as { kind: "ibi" | "cedula" | "catastro"; status: string; submitted_at: string | null }[] }));
  await db.from("agency_assets").update({ alerts, alert_level: worstLevel(alerts, !!a.report_id), updated_at: new Date().toISOString() }).eq("agency_id", a.agency_id).eq("id", assetId);
}

/** Recalcula todas las alertas de la agencia (las caducidades avanzan con el tiempo). */
export async function recomputeAgency(agencyId: string) {
  const db = createAdminClient();
  const { data } = await db.from("agency_assets").select("id").eq("agency_id", agencyId);
  for (const a of data ?? []) await recomputeAlerts(a.id);
}

export async function getAssetForMember(m: Membership, assetId: string) {
  const db = createAdminClient();
  const { data } = await db.from("agency_assets").select("*").eq("id", assetId).eq("agency_id", m.agency.id).maybeSingle();
  return data;
}

/* ------------------------------ Documentos ------------------------------ */

const AI_KINDS: AiDocKind[] = ["ite", "nota_simple", "ibi", "deudas", "cedula", "cee"];

export async function addDocument(m: Membership, assetId: string, kind: DocKind, text: string) {
  assertWritable(m.agency);
  const asset = await getAssetForMember(m, assetId);
  if (!asset) throw new Error("Inmueble no encontrado.");
  const doc = AI_KINDS.includes(kind as AiDocKind) ? await extractDocument(kind as AiDocKind, text) : null;
  if (doc) {
    const v = await verifyForAsset(asset, doc);
    if (v.status === "invalido") {
      await logRejection(m, asset.id, kind, v.reasons);
      throw new DocumentRejected(v.reasons);
    }
    return saveDocument(m, asset, kind, doc, { fallbackSummary: text.slice(0, 280), review: v.status === "dudoso" ? v.reasons[0] : null });
  }
  return saveDocument(m, asset, kind, doc, { fallbackSummary: text.slice(0, 280) });
}

/** Documento que no es de este inmueble o está incompleto: no entra en el expediente. */
export class DocumentRejected extends Error {
  constructor(public reasons: string[]) { super(REJECT_PREFIX + reasons.join(" ")); }
}

/** ¿Es el documento de este inmueble? Compara lo extraído con la dirección, planta, puerta y referencias del expediente. */
export async function verifyForAsset(asset: { id: string; property_id: string | null; ref_catastral: string | null; address?: string | null; floor?: string | null; door?: string | null }, doc: Awaited<ReturnType<typeof extractDocument>>): Promise<Verdict> {
  const { data: prop } = asset.property_id ? await createAdminClient().from("properties").select("ref_catastral, address, municipality").eq("id", asset.property_id).maybeSingle() : { data: null };
  const d = doc.datos as { referencia_catastral?: string | null };
  return verifyDocument(doc.identificacion, doc.completitud, { address: asset.address || prop?.address, floor: asset.floor, door: asset.door, refs: [prop?.ref_catastral, asset.ref_catastral], city: prop?.municipality ?? null }, d.referencia_catastral ?? null);
}

export async function logRejection(m: Membership, assetId: string, kind: DocKind, reasons: string[], fileName?: string | null) {
  await createAdminClient().from("agency_activities").insert({ agency_id: m.agency.id, asset_id: assetId, kind: "sistema", actor: "ia", section: "documentacion", body: rejectionBody(DOC_LABEL[kind] ?? kind, reasons, fileName), done_at: new Date().toISOString(), created_by: m.userId });
  // Queda como alerta del expediente hasta que se suba el documento correcto.
  await recomputeAlerts(assetId);
}

/**
 * Guarda lo que el lector extrajo de un documento (pegado o subido como archivo), lo cruza con el
 * Catastro y el anuncio, lo deja pendiente de revisión si tiene datos sensibles y recalcula las alertas.
 */
export async function saveDocument(m: Membership, asset: { id: string; property_id: string | null; ref_catastral: string | null; m2: number | string | null }, kind: DocKind, doc: Awaited<ReturnType<typeof extractDocument>> | null, opts: { fallbackSummary?: string | null; fileId?: string | null; review?: string | null } = {}) {
  const db = createAdminClient();
  let extracted: Record<string, unknown> | null = null, checks: unknown[] = [], summary: string | null = opts.fallbackSummary ?? null, issued: string | null = null, expires: string | null = null;
  if (doc) {
    const { data: prop } = asset.property_id ? await db.from("properties").select("ref_catastral, built_m2").eq("id", asset.property_id).single() : { data: null };
    checks = crossCheck(doc, { ref: prop?.ref_catastral ?? asset.ref_catastral, builtM2: prop?.built_m2 ? Number(prop.built_m2) : null, advertisedM2: asset.m2 ? Number(asset.m2) : null });
    extracted = doc as unknown as Record<string, unknown>;
    summary = doc.resumen;
    const dates = docDates(kind, doc.datos);
    issued = dates.issued; expires = dates.expires;
  }
  // Datos monetarios, personales o financieros: quedan pendientes de revisión antes de usarse.
  // Si no se ha podido comprobar que sea de este inmueble, también queda pendiente de revisión.
  if (opts.review) checks = [{ level: "amber", text: opts.review }, ...checks];
  const needsReview = !!opts.review || isSensitiveDoc(kind, ((extracted as { datos?: Record<string, unknown> } | null)?.datos) ?? {});
  const { data: row, error } = await db.from("agency_documents").insert({ agency_id: m.agency.id, asset_id: asset.id, kind, issued_at: issued, expires_at: expires, summary, extracted, checks, uploaded_by: m.userId, needs_review: needsReview, file_id: opts.fileId ?? null }).select("id").single();
  if (error) throw new Error(error.message);
  await db.from("agency_activities").insert({ agency_id: m.agency.id, asset_id: asset.id, kind: "sistema", actor: "ia", section: "documentacion", body: `Leído: ${DOC_LABEL[kind] ?? kind}${needsReview ? " (pendiente de revisar: tiene datos sensibles)" : ""}.`, done_at: new Date().toISOString(), created_by: m.userId });
  await recomputeAlerts(asset.id);
  return { id: row.id as string, checks, summary, expires, needsReview };
}

/* ------------------------------ Enlaces con marca ------------------------------ */

export async function createShare(m: Membership, assetId: string, comment: string | null, agentName: string | null) {
  assertWritable(m.agency);
  const asset = await getAssetForMember(m, assetId);
  if (!asset?.report_id) throw new Error("Este inmueble aún no tiene informe.");
  const token = randomBytes(12).toString("base64url");
  const db = createAdminClient();
  const { error } = await db.from("agency_shares").insert({ token, agency_id: m.agency.id, asset_id: assetId, report_id: asset.report_id, agent_comment: comment?.trim() || null, agent_name: agentName?.trim() || null, created_by: m.userId });
  if (error) throw new Error(error.message);
  return token;
}

/* ------------------------------ Claves de API ------------------------------ */

export const hashKey = (key: string) => createHash("sha256").update(key).digest("hex");

export async function createApiKey(m: Membership, name: string) {
  assertWritable(m.agency);
  const key = `ul_${randomBytes(24).toString("base64url")}`;
  const db = createAdminClient();
  const { error } = await db.from("agency_api_keys").insert({ agency_id: m.agency.id, name: name.trim() || "CRM", prefix: key.slice(0, 10), key_hash: hashKey(key), created_by: m.userId });
  if (error) throw new Error(error.message);
  return key; // se muestra una sola vez
}

export async function agencyFromApiKey(req: Request): Promise<string | null> {
  const auth = req.headers.get("authorization") ?? "";
  const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : req.headers.get("x-api-key")?.trim();
  if (!key || !key.startsWith("ul_")) return null;
  const db = createAdminClient();
  const { data } = await db.from("agency_api_keys").select("id, agency_id").eq("key_hash", hashKey(key)).is("revoked_at", null).maybeSingle();
  if (!data) return null;
  await db.from("agency_api_keys").update({ last_used_at: new Date().toISOString() }).eq("agency_id", data.agency_id).eq("id", data.id);
  return data.agency_id as string;
}

/* ------------------------------ Equipo ------------------------------ */

/**
 * Crea una invitación y devuelve su enlace para compartirlo (email, WhatsApp…). Al abrirlo, el agente
 * entra con su email (enlace mágico) y queda unido a la agencia si el email coincide.
 */
export async function inviteMember(m: Membership, email: string, role: Exclude<Role, "owner">, origin: string) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const { data: inv, error } = await db.from("agency_invites").insert({ agency_id: m.agency.id, email: email.trim().toLowerCase(), role, invited_by: m.userId }).select("token").single();
  if (error) throw new Error(error.message);
  return { link: `${origin}/panel/unirse/${inv.token}` };
}

export async function acceptInvite(token: string, user: { id: string; email?: string | null }) {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return { ok: false as const, error: "Invitación no encontrada." };
  const db = createAdminClient();
  const { data: inv } = await db.from("agency_invites").select("id, agency_id, email, role, accepted_at").eq("token", token).maybeSingle();
  if (!inv) return { ok: false as const, error: "Invitación no encontrada." };
  if (inv.accepted_at) return { ok: true as const, agencyId: inv.agency_id as string };
  if ((user.email ?? "").toLowerCase() !== String(inv.email).toLowerCase()) return { ok: false as const, error: `Esta invitación es para ${inv.email}. Entra con ese email.` };
  if ((await claimAccountType(user.id, "agencia")) !== "agencia") return { ok: false as const, error: `${AGENCY_ONLY} Pide a la agencia que te invite con otro email.` };
  const { error } = await db.from("agency_members").upsert({ agency_id: inv.agency_id, user_id: user.id, role: inv.role }, { onConflict: "agency_id,user_id" });
  if (error) return { ok: false as const, error: error.message };
  await db.from("agency_invites").update({ accepted_at: new Date().toISOString() }).eq("agency_id", inv.agency_id).eq("id", inv.id);
  return { ok: true as const, agencyId: inv.agency_id as string };
}

/** Cambia el rol de alguien del equipo. Al titular no se le cambia, ni nadie se cambia a sí mismo. */
export async function setMemberRole(m: Membership, userId: string, role: Exclude<Role, "owner">) {
  assertWritable(m.agency);
  if (userId === m.userId) throw new Error("No puedes cambiar tu propio rol.");
  const db = createAdminClient();
  const { data } = await db.from("agency_members").select("role").eq("agency_id", m.agency.id).eq("user_id", userId).maybeSingle();
  if (!data) throw new Error("Esa persona no está en el equipo.");
  if (data.role === "owner") throw new Error("El rol del titular no se cambia.");
  const { error } = await db.from("agency_members").update({ role }).eq("agency_id", m.agency.id).eq("user_id", userId);
  if (error) throw new Error(error.message);
  return data.role as Role;
}

/** Agencia completa por id (para la API con clave y los procesos programados). */
export async function agencyById(id: string): Promise<Agency | null> {
  const { data } = await createAdminClient().from("agencies").select(AGENCY_COLS).eq("id", id).maybeSingle();
  return (data as Agency | null) ?? null;
}

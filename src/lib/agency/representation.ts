import "server-only";
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { agencyById, assertWritable, recomputeAlerts, type Membership } from "./service";
import { lcFirst, powerCovers, SCOPES, type Registry, type Scope } from "./representation-core";

/**
 * Representación ante organismos públicos. El propietario otorga el poder en Represent@ o en el REA
 * (o firma una autorización), la agencia lo verifica y después hace los trámites en la sede con su propio
 * certificado. Urbalens prepara los datos, lleva el control y recoge el resultado en el expediente.
 */

export type Power = { id: string; asset_id: string; contact_id: string | null; token: string; scopes: Scope[]; status: string; registries: Registry[]; evidence_file_id: string | null; expires_at: string | null; declared_at: string | null; verified_at: string | null; created_at: string };
export type Procedure = { id: string; asset_id: string; power_id: string | null; kind: Scope; status: string; entry_number: string | null; submitted_at: string | null; received_at: string | null; notes: string | null; created_at: string };
const PCOLS = "id, asset_id, contact_id, token, scopes, status, registries, evidence_file_id, expires_at, declared_at, verified_at, created_at";
const TCOLS = "id, asset_id, power_id, kind, status, entry_number, submitted_at, received_at, notes, created_at";

const log = (agencyId: string, assetId: string, userId: string | null, body: string) =>
  createAdminClient().from("agency_activities").insert({ agency_id: agencyId, asset_id: assetId, kind: "sistema", actor: "sistema", section: "representacion", body, done_at: new Date().toISOString(), created_by: userId });

export async function listRepresentation(agencyId: string, assetId: string) {
  const db = createAdminClient();
  const [{ data: powers }, { data: procedures }] = await Promise.all([
    db.from("agency_powers").select(PCOLS).eq("agency_id", agencyId).eq("asset_id", assetId).order("created_at", { ascending: false }),
    db.from("agency_procedures").select(TCOLS).eq("agency_id", agencyId).eq("asset_id", assetId).order("created_at", { ascending: false }),
  ]);
  return { powers: (powers ?? []) as Power[], procedures: (procedures ?? []) as Procedure[] };
}

export async function requestPower(m: Membership, assetId: string, contactId: string | null, scopes: Scope[]) {
  assertWritable(m.agency);
  if (!m.agency.legal_name || !m.agency.tax_id) throw new Error("Completa la razón social y el NIF de la agencia en «Marca e integración»: el propietario los necesita para apoderaros.");
  if (!scopes.length) throw new Error("Elige al menos un trámite.");
  const token = randomBytes(18).toString("base64url");
  const { error } = await createAdminClient().from("agency_powers").insert({ agency_id: m.agency.id, asset_id: assetId, contact_id: contactId, token, scopes, created_by: m.userId });
  if (error) throw new Error(error.message);
  await log(m.agency.id, assetId, m.userId, `Autorización de representación pedida al propietario (${scopes.map((s) => lcFirst(SCOPES[s].label)).join(", ")}).`);
  return token;
}

/** Contexto público del enlace del propietario. */
export async function powerContext(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const db = createAdminClient();
  const { data: power } = await db.from("agency_powers").select(`${PCOLS}, agency_id, created_by`).eq("token", token).maybeSingle();
  if (!power || power.status === "revocado" || power.status === "rechazado") return null;
  const agency = await agencyById(power.agency_id);
  if (!agency) return null;
  const { data: asset } = await db.from("agency_assets").select("id, address, title, ref_catastral").eq("agency_id", power.agency_id).eq("id", power.asset_id).single();
  const { data: owner } = power.contact_id ? await db.from("agency_contacts").select("full_name").eq("agency_id", power.agency_id).eq("id", power.contact_id).maybeSingle() : { data: null };
  const m: Membership = { agency, role: "agent", userId: power.created_by as string, email: "el propietario (autorización)" };
  return { power: power as Power & { agency_id: string; created_by: string }, agency, asset: asset!, owner: owner?.full_name ?? null, m };
}

/** El propietario indica que ya ha otorgado el poder (y dónde). La agencia lo verifica después. */
export async function declarePower(token: string, registries: Registry[], expiresAt: string | null) {
  const c = await powerContext(token);
  if (!c) throw new Error("Este enlace ya no está activo.");
  if (!registries.length) throw new Error("Indica dónde has otorgado la autorización.");
  await createAdminClient().from("agency_powers").update({ status: c.power.status === "verificado" ? "verificado" : "declarado", registries, expires_at: expiresAt, declared_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("agency_id", c.agency.id).eq("id", c.power.id);
  await log(c.agency.id, c.asset.id, c.power.created_by, `El propietario indica que ha otorgado la autorización en ${registries.map((r) => (r === "represent" ? "Represent@" : r === "rea" ? "el REA" : "un documento firmado")).join(" y ")}. Pendiente de verificar.`);
}

export async function getPower(m: Membership, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient().from("agency_powers").select(PCOLS).eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  return (data as Power | null) ?? null;
}

/** La agencia comprueba el poder en el registro (o el documento) y lo da por bueno. */
export async function setPowerStatus(m: Membership, p: Power, status: "verificado" | "rechazado" | "revocado", expiresAt?: string | null) {
  assertWritable(m.agency);
  await createAdminClient().from("agency_powers").update({ status, expires_at: expiresAt ?? p.expires_at, verified_at: status === "verificado" ? new Date().toISOString() : null, verified_by: status === "verificado" ? m.userId : null, updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", p.id);
  await log(m.agency.id, p.asset_id, m.userId, `Autorización de representación ${status === "verificado" ? "verificada" : status} por ${m.email ?? "la agencia"}.`);
  await recomputeAlerts(p.asset_id);
}

export async function prepareProcedure(m: Membership, assetId: string, kind: Scope) {
  assertWritable(m.agency);
  const { powers, procedures } = await listRepresentation(m.agency.id, assetId);
  const power = powers.find((p) => powerCovers(p, kind));
  if (!power) throw new Error("No hay una autorización verificada y vigente para este trámite.");
  if (procedures.some((t) => t.kind === kind && (t.status === "preparado" || t.status === "presentado"))) throw new Error("Ya hay un trámite en curso de este tipo.");
  await createAdminClient().from("agency_procedures").insert({ agency_id: m.agency.id, asset_id: assetId, power_id: power.id, kind, created_by: m.userId });
  await log(m.agency.id, assetId, m.userId, `Trámite preparado: ${lcFirst(SCOPES[kind].label)} (${SCOPES[kind].organism}).`);
}

export async function updateProcedure(m: Membership, id: string, status: "presentado" | "recibido" | "rechazado", input: { entryNumber?: string | null; notes?: string | null } = {}) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const { data: t } = await db.from("agency_procedures").select(TCOLS).eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  if (!t) throw new Error("Trámite no encontrado.");
  const now = new Date().toISOString();
  await db.from("agency_procedures").update({ status, entry_number: input.entryNumber ?? t.entry_number, notes: input.notes ?? t.notes, submitted_at: status === "presentado" ? now : t.submitted_at, received_at: status === "recibido" ? now : t.received_at, updated_at: now }).eq("agency_id", m.agency.id).eq("id", id);
  const label = lcFirst(SCOPES[t.kind as Scope].label);
  await log(m.agency.id, t.asset_id, m.userId, status === "presentado" ? `Trámite presentado: ${label}${input.entryNumber ? ` (registro ${input.entryNumber})` : ""}.` : status === "recibido" ? `Respuesta recibida: ${label}.` : `Trámite rechazado: ${label}${input.notes ? ` · ${input.notes}` : ""}.`);
  await recomputeAlerts(t.asset_id);
}

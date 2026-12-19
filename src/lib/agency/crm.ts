import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { normEmail, normPhone } from "./automations";
import { assertWritable, type Membership } from "./service";
import { initialDoneAt, type Actor } from "./activity";

/**
 * CRM propio de Urbalens: contactos, su relación con los inmuebles, leads y actividad.
 * Datos personales del plan de agencias: la agencia es responsable y Urbalens encargado del tratamiento.
 */

export type ContactRole = "propietario" | "comprador" | "inquilino" | "avalista" | "administrador" | "otro";
export type LeadStatus = "nuevo" | "contactado" | "visita" | "oferta" | "ganado" | "perdido";
export const LEAD_STATUS: [LeadStatus, string][] = [["nuevo", "Nuevo"], ["contactado", "Contactado"], ["visita", "Visita"], ["oferta", "Oferta"], ["ganado", "Ganado"], ["perdido", "Perdido"]];
export const ROLE_LABEL: Record<ContactRole, string> = { propietario: "Propietario", comprador: "Comprador", inquilino: "Inquilino", avalista: "Avalista", administrador: "Administrador de fincas", otro: "Otro" };

export type ContactInput = {
  full_name: string; email?: string | null; phone?: string | null; id_doc?: string | null; address?: string | null;
  roles?: string[]; notes?: string | null; source?: string; external_ref?: string | null;
  legal_basis?: "precontractual" | "contrato" | "consentimiento" | "interes_legitimo"; marketing_consent?: boolean;
};

const CONTACT_COLS = "id, full_name, email, phone, id_doc, address, roles, notes, source, external_ref, legal_basis, consent_at, marketing_consent, created_at, updated_at";

function clean(i: ContactInput) {
  return {
    full_name: i.full_name.trim().slice(0, 160),
    email: normEmail(i.email),
    phone: i.phone?.replace(/[^\d+]/g, "").slice(0, 20) || null,
    id_doc: i.id_doc?.replace(/\s/g, "").toUpperCase().slice(0, 20) || null,
    address: i.address?.trim().slice(0, 240) || null,
    roles: [...new Set((i.roles ?? []).filter((r) => ["propietario", "comprador", "inquilino", "avalista", "administrador", "otro"].includes(r)))],
    notes: i.notes?.trim().slice(0, 4000) || null,
    source: i.source ?? "manual",
    external_ref: i.external_ref?.trim() || null,
    legal_basis: i.legal_basis ?? "precontractual",
    marketing_consent: !!i.marketing_consent,
    consent_at: i.marketing_consent || i.legal_basis === "consentimiento" ? new Date().toISOString() : null,
  };
}

/** Contactos de la agencia con el mismo email o teléfono (duplicados). */
export async function findDuplicates(agencyId: string, i: { email?: string | null; phone?: string | null }, exceptId?: string) {
  const email = normEmail(i.email), phone = normPhone(i.phone);
  if (!email && !phone) return [];
  const db = createAdminClient();
  const { data } = await db.from("agency_contacts").select("id, full_name, email, phone").eq("agency_id", agencyId).or([email ? `email.eq.${email}` : null, phone ? `phone.ilike.%${phone}` : null].filter(Boolean).join(","));
  return (data ?? []).filter((c) => c.id !== exceptId);
}

export async function createContact(m: Membership, input: ContactInput, opts: { allowDuplicate?: boolean } = {}) {
  assertWritable(m.agency);
  const row = clean(input);
  if (row.full_name.length < 2) throw new Error("Escribe el nombre del contacto.");
  if (!opts.allowDuplicate) {
    const dups = await findDuplicates(m.agency.id, row);
    if (dups.length) return { contact: null, duplicates: dups };
  }
  const db = createAdminClient();
  const { data, error } = await db.from("agency_contacts").insert({ ...row, agency_id: m.agency.id, created_by: m.userId }).select(CONTACT_COLS).single();
  if (error) throw new Error(error.message);
  await addActivity(m, { contact_id: data.id, kind: "sistema", body: `Contacto creado (${row.source}).` });
  return { contact: data, duplicates: [] };
}

export async function updateContact(m: Membership, id: string, input: ContactInput) {
  assertWritable(m.agency);
  const row = clean(input);
  const db = createAdminClient();
  const { error } = await db.from("agency_contacts").update({ ...row, updated_at: new Date().toISOString() }).eq("id", id).eq("agency_id", m.agency.id);
  if (error) throw new Error(error.message);
}

export async function getContact(m: Membership, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await createAdminClient().from("agency_contacts").select(CONTACT_COLS).eq("id", id).eq("agency_id", m.agency.id).maybeSingle();
  return data;
}

/** Derecho de supresión. Si el contacto es parte de un contrato validado, sus datos se conservan por obligación legal. */
export async function deleteContact(m: Membership, id: string) {
  const db = createAdminClient();
  const { data: contracts } = await db.from("agency_contracts").select("id, data, status").eq("agency_id", m.agency.id).in("status", ["validado", "firmado"]);
  const inContract = (contracts ?? []).some((c) => JSON.stringify(c.data ?? {}).includes(id));
  if (inContract) throw new Error("Este contacto es parte de un contrato validado: sus datos deben conservarse mientras duren las obligaciones legales. Puedes limitar su uso anotándolo en el contacto.");
  const { error } = await db.from("agency_contacts").delete().eq("id", id).eq("agency_id", m.agency.id);
  if (error) throw new Error(error.message);
}

/** Derecho de acceso y portabilidad: todo lo que la agencia guarda de un contacto. */
export async function exportContact(m: Membership, id: string) {
  const db = createAdminClient();
  const contact = await getContact(m, id);
  if (!contact) return null;
  const [{ data: assets }, { data: leads }, { data: activities }] = await Promise.all([
    db.from("agency_asset_contacts").select("role, created_at, agency_assets(address, ref_catastral, operation)").eq("agency_id", m.agency.id).eq("contact_id", id),
    db.from("agency_leads").select("kind, status, budget, zone, needs, source, created_at, updated_at").eq("agency_id", m.agency.id).eq("contact_id", id),
    db.from("agency_activities").select("kind, body, due_at, done_at, actor, section, created_at").eq("agency_id", m.agency.id).eq("contact_id", id).order("created_at"),
  ]);
  return { exportado_el: new Date().toISOString(), responsable: m.agency.name, contacto: contact, inmuebles: assets ?? [], oportunidades: leads ?? [], actividad: activities ?? [] };
}

export async function linkContact(m: Membership, assetId: string, contactId: string, role: ContactRole) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const contact = await getContact(m, contactId);
  if (!contact) throw new Error("Contacto no encontrado.");
  const { error } = await db.from("agency_asset_contacts").upsert({ asset_id: assetId, contact_id: contactId, agency_id: m.agency.id, role }, { onConflict: "asset_id,contact_id,role" });
  if (error) throw new Error(error.message);
  if (!contact.roles.includes(role)) await db.from("agency_contacts").update({ roles: [...contact.roles, role], updated_at: new Date().toISOString() }).eq("agency_id", m.agency.id).eq("id", contactId);
  await addActivity(m, { contact_id: contactId, asset_id: assetId, kind: "sistema", body: `Vinculado al inmueble como ${ROLE_LABEL[role].toLowerCase()}.` });
}

export async function unlinkContact(m: Membership, assetId: string, contactId: string, role: string) {
  await createAdminClient().from("agency_asset_contacts").delete().eq("asset_id", assetId).eq("contact_id", contactId).eq("role", role).eq("agency_id", m.agency.id);
}

export async function assetContacts(agencyId: string, assetId: string) {
  const { data } = await createAdminClient().from("agency_asset_contacts").select("role, agency_contacts(id, full_name, email, phone, id_doc, address)").eq("asset_id", assetId).eq("agency_id", agencyId);
  return (data ?? []).map((r) => ({ role: r.role as ContactRole, contact: (Array.isArray(r.agency_contacts) ? r.agency_contacts[0] : r.agency_contacts) as { id: string; full_name: string; email: string | null; phone: string | null; id_doc: string | null; address: string | null } })).filter((r) => r.contact);
}

/* ------------------------------ Leads ------------------------------ */

export async function createLead(m: Pick<Membership, "agency" | "userId">, i: { contact_id: string; asset_id?: string | null; kind?: "comprador" | "inquilino" | "propietario"; budget?: number | null; zone?: string | null; needs?: string | null; source?: string }) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const { data, error } = await db.from("agency_leads").insert({
    agency_id: m.agency.id, contact_id: i.contact_id, asset_id: i.asset_id ?? null, kind: i.kind ?? "comprador",
    budget: i.budget && i.budget > 0 ? i.budget : null, zone: i.zone?.trim() || null, needs: i.needs?.trim().slice(0, 4000) || null,
    source: i.source ?? "manual", assigned_to: m.userId,
  }).select("id").single();
  if (error) throw new Error(error.message);
  await db.from("agency_lead_stages").insert({ agency_id: m.agency.id, lead_id: data.id, from_status: null, to_status: "nuevo", changed_by: m.userId });
  await db.from("agency_activities").insert({ agency_id: m.agency.id, contact_id: i.contact_id, asset_id: i.asset_id ?? null, lead_id: data.id, kind: "sistema", actor: "sistema", section: "crm", done_at: new Date().toISOString(), body: `Nueva oportunidad (${i.source ?? "manual"}).`, created_by: m.userId });
  return data.id as string;
}

export async function setLeadStatus(m: Membership, leadId: string, status: LeadStatus, lostReason?: string | null) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const { data: lead } = await db.from("agency_leads").select("id, contact_id, asset_id, status").eq("id", leadId).eq("agency_id", m.agency.id).maybeSingle();
  if (!lead) throw new Error("Oportunidad no encontrada.");
  const at = new Date().toISOString();
  const changed = lead.status !== status;
  // La fecha de etapa solo cambia si cambia la etapa: es lo que mide la antigüedad del pipeline.
  await db.from("agency_leads").update({ status, lost_reason: status === "perdido" ? lostReason?.trim() || null : null, updated_at: at, ...(changed ? { stage_changed_at: at } : {}) }).eq("agency_id", m.agency.id).eq("id", leadId);
  if (changed) await db.from("agency_lead_stages").insert({ agency_id: m.agency.id, lead_id: leadId, from_status: lead.status, to_status: status, changed_at: at, changed_by: m.userId });
  const label = LEAD_STATUS.find(([k]) => k === status)?.[1] ?? status;
  await db.from("agency_activities").insert({ agency_id: m.agency.id, contact_id: lead.contact_id, asset_id: lead.asset_id, lead_id: leadId, kind: "sistema", actor: "sistema", section: "crm", done_at: new Date().toISOString(), body: `Estado: ${label}${status === "perdido" && lostReason ? ` · ${lostReason}` : ""}.`, created_by: m.userId });
}

/** Datos editables de una oportunidad (no la etapa: eso es setLeadStatus, que guarda el historial). */
export async function updateLead(m: Membership, leadId: string, i: { kind?: "comprador" | "inquilino" | "propietario"; budget?: number | null; zone?: string | null; needs?: string | null }) {
  assertWritable(m.agency);
  const db = createAdminClient();
  const { data: lead } = await db.from("agency_leads").select("id, contact_id, asset_id").eq("id", leadId).eq("agency_id", m.agency.id).maybeSingle();
  if (!lead) throw new Error("Oportunidad no encontrada.");
  const row: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (i.kind) row.kind = i.kind;
  if (i.budget !== undefined) row.budget = i.budget && i.budget > 0 ? i.budget : null;
  if (i.zone !== undefined) row.zone = i.zone?.trim().slice(0, 160) || null;
  if (i.needs !== undefined) row.needs = i.needs?.trim().slice(0, 4000) || null;
  const { error } = await db.from("agency_leads").update(row).eq("agency_id", m.agency.id).eq("id", leadId);
  if (error) throw new Error(error.message);
  await db.from("agency_activities").insert({ agency_id: m.agency.id, contact_id: lead.contact_id, asset_id: lead.asset_id, lead_id: leadId, kind: "sistema", actor: "sistema", section: "crm", done_at: new Date().toISOString(), body: "Oportunidad actualizada.", created_by: m.userId });
}

/* ------------------------------ Actividad ------------------------------ */

export async function addActivity(m: Pick<Membership, "agency" | "userId">, i: { contact_id?: string | null; asset_id?: string | null; lead_id?: string | null; kind: string; body: string; due_at?: string | null; actor?: Actor; section?: string | null }) {
  // Lo manual que ya ha pasado queda hecho; solo una visita o tarea futura queda en la agenda.
  const auto = i.kind === "sistema";
  const { error } = await createAdminClient().from("agency_activities").insert({
    agency_id: m.agency.id, contact_id: i.contact_id ?? null, asset_id: i.asset_id ?? null, lead_id: i.lead_id ?? null,
    kind: i.kind, body: i.body.slice(0, 4000), due_at: i.due_at ?? null, done_at: initialDoneAt(i.kind, i.due_at ?? null),
    actor: i.actor ?? (auto ? "sistema" : "persona"), section: i.section ?? (auto ? "crm" : null), created_by: m.userId,
  });
  if (error) throw new Error(error.message);
}

/* ------------------------------ Importación y API ------------------------------ */

/**
 * Alta o actualización de contactos desde un CSV o la API del CRM. Se emparejan por external_ref,
 * después por email o teléfono, para no duplicar.
 */
export async function upsertContacts(agency: Membership["agency"], userId: string | null, rows: ContactInput[], source: string) {
  assertWritable(agency);
  const db = createAdminClient();
  let created = 0, updated = 0, skipped = 0;
  for (const raw of rows.slice(0, 1000)) {
    if (!raw.full_name || raw.full_name.trim().length < 2) { skipped++; continue; }
    const row = clean({ ...raw, source });
    let id: string | null = null;
    if (row.external_ref) id = (await db.from("agency_contacts").select("id").eq("agency_id", agency.id).eq("external_ref", row.external_ref).maybeSingle()).data?.id ?? null;
    if (!id) id = (await findDuplicates(agency.id, row))[0]?.id ?? null;
    if (id) {
      await db.from("agency_contacts").update({ ...row, updated_at: new Date().toISOString() }).eq("agency_id", agency.id).eq("id", id);
      updated++;
    } else {
      const { error } = await db.from("agency_contacts").insert({ ...row, agency_id: agency.id, created_by: userId });
      if (error) skipped++; else created++;
    }
  }
  return { created, updated, skipped };
}

/** Solicitud que llega de un formulario web o de un portal (API v1): contacto sin duplicar + lead + nota. */
export async function leadFromApi(agency: Membership["agency"], i: { name: string; email?: string | null; phone?: string | null; message?: string | null; asset_ref?: string | null; kind?: "comprador" | "inquilino" | "propietario"; source?: string; marketing_consent?: boolean }) {
  const db = createAdminClient();
  const sys = { agency, userId: null as unknown as string };
  const dup = (await findDuplicates(agency.id, i))[0];
  let contactId = dup?.id as string | undefined;
  if (!contactId) {
    const row = clean({ full_name: i.name, email: i.email, phone: i.phone, roles: [i.kind ?? "comprador"], source: i.source ?? "api", marketing_consent: i.marketing_consent });
    const { data, error } = await db.from("agency_contacts").insert({ ...row, agency_id: agency.id }).select("id").single();
    if (error) throw new Error(error.message);
    contactId = data.id as string;
  }
  let assetId: string | null = null;
  if (i.asset_ref) assetId = (await db.from("agency_assets").select("id").eq("agency_id", agency.id).eq("external_ref", i.asset_ref).maybeSingle()).data?.id ?? null;
  const leadId = await createLead(sys, { contact_id: contactId, asset_id: assetId, kind: i.kind, source: i.source ?? "api", needs: i.message ?? null });
  if (i.message) await addActivity(sys, { contact_id: contactId, asset_id: assetId, lead_id: leadId, kind: "email", body: i.message });
  return { leadId, contactId, duplicate: !!dup };
}

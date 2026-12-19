import "server-only";
/** Captación de propietarios: alta rápida, propuesta con datos oficiales, respuesta del propietario y embudo. */
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { addAssets, assertWritable, normalizeOperation, type Membership } from "./service";
import { addActivity, createContact, createLead, linkContact, setLeadStatus } from "./crm";
import { audit } from "./audit-log";
import { notifyTeam } from "./selection";
import { publicUrl } from "./visits";
import type { AgencyDoc, Operation } from "./alerts";
import type { ReportSections } from "@/lib/report/types";
import { buildFacts, defaultPlan, RESPONSE_LABEL, type ProposalFacts, type ProposalResponse } from "./captacion-core";

const db = () => createAdminClient();
const one = <T,>(x: T | T[] | null | undefined): T | null => (Array.isArray(x) ? x[0] ?? null : x ?? null);
const PROPOSAL_DAYS = 30;

type AssetLite = { id: string; agency_id: string; operation: string | null; title: string | null; address: string | null; report_id?: string | null; m2?: number | string | null; stage?: string | null };

/* ------------------------------ Alta de un propietario ------------------------------ */

export type NewOwner = { name: string; email: string | null; phone: string | null; address: string; floor: string | null; door: string | null; operation: string; source: string | null; notes: string | null };

/** Propietario nuevo: contacto, inmueble en captación (se genera su informe) y oportunidad de captación. */
export async function addOwner(m: Membership, i: NewOwner) {
  assertWritable(m.agency);
  if (i.name.trim().length < 2) throw new Error("Escribe el nombre del propietario.");
  if (i.address.trim().length < 5) throw new Error("Escribe la dirección del inmueble (calle y número).");
  const { contact, duplicates } = await createContact(m, { full_name: i.name, email: i.email, phone: i.phone, roles: ["propietario"], source: i.source || "captacion", notes: i.notes, legal_basis: "precontractual" });
  const contactId = contact?.id ?? duplicates[0]?.id;
  if (!contactId) throw new Error("No se pudo guardar el contacto.");
  const { ids } = await addAssets(m.agency.id, [{ address: i.address, floor: i.floor, door: i.door, operation: normalizeOperation(i.operation) }], { source: "manual", agentId: m.userId });
  const assetId = ids[0];
  if (!assetId) throw new Error("Ese inmueble ya está en tu cartera. Búscalo en Inmuebles y añade allí al propietario.");
  await db().from("agency_assets").update({ stage: "captacion" }).eq("id", assetId).eq("agency_id", m.agency.id);
  await linkContact(m, assetId, contactId, "propietario");
  const lead = await createLead(m, { contact_id: contactId, asset_id: assetId, kind: "propietario", needs: i.notes, source: i.source || "captacion" });
  await addActivity(m, { asset_id: assetId, contact_id: contactId, lead_id: (lead as { id?: string })?.id ?? null, kind: "sistema", section: "captacion", body: `Propietario en captación: ${i.name.trim()}.` });
  return { assetId, reused: !contact };
}

/* ------------------------------ Propuesta ------------------------------ */

/** Datos oficiales del inmueble tal como los verá el propietario, y lo necesario para preparar la propuesta. */
export async function proposalContext(m: Membership, a: AssetLite) {
  const [{ data: rep }, { data: docs }, { data: owner }, { data: last }] = await Promise.all([
    a.report_id ? db().from("reports").select("sections, properties(ref_catastral, year_built, built_m2)").eq("id", a.report_id).maybeSingle() : Promise.resolve({ data: null }),
    db().from("agency_documents").select("kind, issued_at, expires_at, created_at, extracted").eq("agency_id", m.agency.id).eq("asset_id", a.id),
    db().from("agency_asset_contacts").select("contact_id, agency_contacts(full_name, email, phone)").eq("agency_id", m.agency.id).eq("asset_id", a.id).eq("role", "propietario").limit(1).maybeSingle(),
    db().from("agency_proposals").select("fee").eq("agency_id", m.agency.id).not("fee", "is", null).order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const op = normalizeOperation(a.operation) as Operation;
  const facts = buildFacts({
    address: a.title || a.address || "el inmueble", operation: op, sections: (rep?.sections ?? null) as ReportSections | null,
    docs: (docs ?? []) as AgencyDoc[], prop: one(rep?.properties as never) as { ref_catastral: string; year_built: number | null; built_m2: number | null } | null,
    m2: a.m2 == null ? null : Number(a.m2),
  });
  const oc = one(owner?.agency_contacts as never) as { full_name: string; email: string | null; phone: string | null } | null;
  return { facts, operation: op, hasReport: !!rep, owner: oc ? { id: owner!.contact_id as string, ...oc } : null, plan: defaultPlan(op), fee: (last?.fee as string | null) ?? null };
}

export type ProposalInput = { price: number | null; priceNote: string | null; fee: string | null; plan: string[]; note: string | null };

export async function createProposal(m: Membership, a: AssetLite, i: ProposalInput) {
  assertWritable(m.agency);
  const ctx = await proposalContext(m, a);
  const plan = i.plan.map((x) => x.trim()).filter(Boolean).slice(0, 8).map((x) => x.slice(0, 300));
  // La oportunidad de captación del inmueble: la que hay, o una nueva si el propietario está vinculado.
  const { data: lead } = await db().from("agency_leads").select("id, status").eq("agency_id", m.agency.id).eq("asset_id", a.id).eq("kind", "propietario").neq("status", "perdido").order("created_at", { ascending: false }).limit(1).maybeSingle();
  let leadId = (lead?.id as string | undefined) ?? null;
  if (!leadId && ctx.owner) leadId = ((await createLead(m, { contact_id: ctx.owner.id, asset_id: a.id, kind: "propietario", source: "captacion" })) as { id?: string })?.id ?? null;
  const token = randomBytes(18).toString("base64url");
  const { error } = await db().from("agency_proposals").insert({
    token, agency_id: m.agency.id, asset_id: a.id, lead_id: leadId, contact_id: ctx.owner?.id ?? null, operation: ctx.operation,
    price_suggested: i.price, price_note: i.priceNote?.slice(0, 600) || null, fee: i.fee?.slice(0, 600) || null, plan, note: i.note?.slice(0, 1000) || null,
    facts: ctx.facts, expires_at: new Date(Date.now() + PROPOSAL_DAYS * 86_400_000).toISOString(), created_by: m.userId,
  });
  if (error) throw new Error(error.message);
  if (leadId && lead?.status !== "ganado") await setLeadStatus(m, leadId, "oferta");
  await addActivity(m, { asset_id: a.id, lead_id: leadId, contact_id: ctx.owner?.id ?? null, kind: "sistema", section: "captacion", body: `Propuesta preparada para el propietario${i.price ? ` (precio propuesto: ${Math.round(i.price).toLocaleString("es-ES")} €)` : ""}.` });
  return { link: `${publicUrl()}/propuesta/${token}`, owner: ctx.owner, operation: ctx.operation };
}

export type ProposalRow = { id: string; token: string; price_suggested: number | null; views: number; viewed_at: string | null; response: ProposalResponse | null; expires_at: string; revoked_at: string | null; created_at: string };

export async function listProposals(agencyId: string, assetId: string) {
  const { data } = await db().from("agency_proposals").select("id, token, price_suggested, views, viewed_at, response, expires_at, revoked_at, created_at").eq("agency_id", agencyId).eq("asset_id", assetId).order("created_at", { ascending: false }).limit(10);
  return (data ?? []) as ProposalRow[];
}

export async function revokeProposal(m: Membership, id: string) {
  await db().from("agency_proposals").update({ revoked_at: new Date().toISOString() }).eq("id", id).eq("agency_id", m.agency.id);
}

/** Lo que ve el propietario en el enlace. Cuenta la visita mientras el enlace está vigente. */
export async function publicProposal(token: string, count = true) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const { data: p } = await db().from("agency_proposals").select("id, agency_id, asset_id, lead_id, contact_id, operation, price_suggested, price_note, fee, plan, note, facts, views, response, expires_at, revoked_at, created_at, agencies(name, legal_name, brand_color, logo_url, contact_phone, contact_email, website), agency_contacts(full_name)").eq("token", token).maybeSingle();
  if (!p) return null;
  const expired = !!p.revoked_at || new Date(p.expires_at) < new Date();
  if (count && !expired) await db().from("agency_proposals").update({ views: (p.views ?? 0) + 1, viewed_at: new Date().toISOString() }).eq("agency_id", p.agency_id).eq("id", p.id);
  return {
    id: p.id as string, agencyId: p.agency_id as string, assetId: p.asset_id as string, leadId: p.lead_id as string | null, contactId: p.contact_id as string | null,
    operation: p.operation as Operation, price: p.price_suggested == null ? null : Number(p.price_suggested), priceNote: p.price_note as string | null,
    fee: p.fee as string | null, plan: (p.plan ?? []) as string[], note: p.note as string | null, facts: p.facts as ProposalFacts,
    response: p.response as ProposalResponse | null, expired, createdAt: p.created_at as string,
    agency: one(p.agencies as never) as unknown as { name: string; legal_name: string | null; brand_color: string | null; logo_url: string | null; contact_phone: string | null; contact_email: string | null; website: string | null },
    owner: (one(p.agency_contacts as never) as { full_name: string } | null)?.full_name ?? null,
  };
}

/** Respuesta del propietario: queda en el expediente y en el registro, y avisa al equipo al momento. */
export async function respondProposal(token: string, kind: ProposalResponse["kind"], comment: string | null, phone: string | null) {
  const p = await publicProposal(token, false);
  if (!p || p.expired) throw new Error("Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.");
  if (p.response) throw new Error("Ya hemos recibido tu respuesta. Si quieres cambiarla, llámanos.");
  const response: ProposalResponse = { kind, comment: comment?.trim().slice(0, 800) || null, phone: phone?.replace(/[^\d+ ]/g, "").slice(0, 20) || null, at: new Date().toISOString() };
  await db().from("agency_proposals").update({ response }).eq("agency_id", p.agencyId).eq("id", p.id);
  const body = `${RESPONSE_LABEL[kind]}${response.phone ? ` · teléfono ${response.phone}` : ""}${response.comment ? `: «${response.comment}»` : "."}`;
  await db().from("agency_activities").insert({ agency_id: p.agencyId, asset_id: p.assetId, lead_id: p.leadId, contact_id: p.contactId, kind: "sistema", actor: "sistema", section: "captacion", done_at: response.at, body: `Respuesta a la propuesta: ${body}` });
  if (kind !== "ahora_no" && p.leadId) await db().from("agency_activities").insert({ agency_id: p.agencyId, asset_id: p.assetId, lead_id: p.leadId, contact_id: p.contactId, kind: "tarea", actor: "sistema", section: "captacion", due_at: new Date(Date.now() + 86_400_000).toISOString(), body: kind === "encargar" ? "Llamar al propietario para firmar el encargo" : "Llamar al propietario: lo ha pedido desde la propuesta" });
  await audit({ agencyId: p.agencyId, actor: "sistema", action: "propuesta.respuesta", label: RESPONSE_LABEL[kind], entity: "inmueble", entityId: p.assetId, via: "sistema" });
  const where = p.facts.address;
  await notifyTeam(p.agencyId, p.assetId, `proposal-${p.id}`, kind === "ahora_no" ? `El propietario de ${where} dice que ahora no` : `${p.owner ?? "El propietario"} responde a la propuesta de ${where}`, body, `/panel/inmuebles/${p.assetId}?vista=propuesta`);
}

/* ------------------------------ Encargo y embudo ------------------------------ */

/** Encargo firmado: la oportunidad pasa a ganada y el inmueble entra en la cartera. */
export async function markMandate(m: Membership, leadId: string) {
  const { data: l } = await db().from("agency_leads").select("id, asset_id, kind").eq("id", leadId).eq("agency_id", m.agency.id).maybeSingle();
  if (!l || l.kind !== "propietario") throw new Error("Esa oportunidad no es de captación.");
  await setLeadStatus(m, leadId, "ganado");
  if (l.asset_id) {
    await db().from("agency_assets").update({ stage: "cartera", updated_at: new Date().toISOString() }).eq("id", l.asset_id).eq("agency_id", m.agency.id);
    await addActivity(m, { asset_id: l.asset_id, lead_id: leadId, kind: "sistema", section: "captacion", body: "Encargo firmado: el inmueble entra en la cartera." });
  }
}

export type PipelineCard = {
  leadId: string; status: string; name: string; email: string | null; phone: string | null; updatedAt: string; source: string | null;
  asset: { id: string; where: string; operation: string | null; stage: string; reportStatus: string | null } | null;
  proposal: { views: number; viewedAt: string | null; response: ProposalResponse | null; createdAt: string; expired: boolean } | null;
};

/** Embudo de captación: oportunidades de propietario con su inmueble y el estado de su última propuesta. */
export async function captacionPipeline(agencyId: string) {
  const { data: leads } = await db().from("agency_leads").select("id, status, source, updated_at, asset_id, agency_contacts(full_name, email, phone), agency_assets(id, address, title, operation, stage, report_status)").eq("agency_id", agencyId).eq("kind", "propietario").order("updated_at", { ascending: false }).limit(400);
  const assetIds = [...new Set((leads ?? []).map((l) => l.asset_id).filter((x): x is string => !!x))];
  const { data: props } = assetIds.length ? await db().from("agency_proposals").select("asset_id, views, viewed_at, response, created_at, expires_at, revoked_at").eq("agency_id", agencyId).in("asset_id", assetIds).order("created_at", { ascending: false }).limit(1000) : { data: [] as never[] };
  const lastBy = new Map<string, (typeof props extends (infer R)[] | null ? R : never)>();
  for (const p of props ?? []) if (!lastBy.has(p.asset_id)) lastBy.set(p.asset_id, p);
  return (leads ?? []).map((l): PipelineCard => {
    const c = one(l.agency_contacts as never) as { full_name: string; email: string | null; phone: string | null } | null;
    const a = one(l.agency_assets as never) as { id: string; address: string | null; title: string | null; operation: string | null; stage: string | null; report_status: string | null } | null;
    const p = l.asset_id ? lastBy.get(l.asset_id) : undefined;
    return {
      leadId: l.id, status: l.status, name: c?.full_name ?? "Sin nombre", email: c?.email ?? null, phone: c?.phone ?? null, updatedAt: l.updated_at, source: l.source,
      asset: a ? { id: a.id, where: a.title || a.address || "Inmueble", operation: a.operation, stage: a.stage ?? "cartera", reportStatus: a.report_status } : null,
      proposal: p ? { views: p.views ?? 0, viewedAt: p.viewed_at, response: p.response as ProposalResponse | null, createdAt: p.created_at, expired: !!p.revoked_at || new Date(p.expires_at) < new Date() } : null,
    };
  });
}

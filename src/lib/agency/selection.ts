import "server-only";
/** Selección de candidatos y negociación: datos de cada interesado, ofertas, elección y terna para el propietario. */
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { assertWritable, type Membership } from "./service";
import { addActivity, linkContact, setLeadStatus } from "./crm";
import { getAgent } from "./agents";
import { requiredKinds, type LeadDoc } from "./agents-core";
import { audit } from "./audit-log";
import { deliverPending } from "./notify";
import { publicUrl } from "./visits";
import {
  isRental, notChosenMessage, ownerView, rankCandidates, whyFirst,
  type CandidateInput, type Financing, type Offer, type OwnerCandidate, type Ranked, type SelectionContext,
} from "./selection-core";

const db = () => createAdminClient();
const OWNER_LINK_DAYS = 14;
const OFFER_COLS = "id, lead_id, parent_id, party, amount, financing, move_in, deposit_months, conditions, valid_until, status, created_at, decided_at, decided_via";

type AssetLite = { id: string; agency_id: string; operation: string | null; price: number | string | null; title: string | null; address: string | null; chosen_lead_id?: string | null };

/** Contexto de selección del inmueble: precio pedido y criterios del agente de interesados. */
async function selectionContext(agencyId: string, a: AssetLite): Promise<SelectionContext> {
  const agent = await getAgent(agencyId, "interesados");
  return { operation: a.operation, price: a.price == null ? null : Number(a.price), incomeMultiple: agent.rules.incomeMultiple ?? null, required: requiredKinds(agent.rules) };
}

/** Todos los interesados del inmueble con sus documentos, visitas, ofertas y última actividad. */
async function candidateInputs(agencyId: string, assetId: string): Promise<CandidateInput[]> {
  const { data: leads } = await db().from("agency_leads").select("id, contact_id, status, source, created_at, agency_contacts(full_name, email, phone)").eq("agency_id", agencyId).eq("asset_id", assetId).neq("kind", "propietario").limit(300);
  const ids = (leads ?? []).map((l) => l.id);
  if (!ids.length) return [];
  const [{ data: docs }, { data: visits }, { data: offers }, { data: acts }] = await Promise.all([
    db().from("agency_lead_documents").select("lead_id, kind, holder, net_monthly, contract_type").eq("agency_id", agencyId).in("lead_id", ids),
    db().from("agency_visit_bookings").select("lead_id, starts_at, status").eq("agency_id", agencyId).eq("asset_id", assetId).in("lead_id", ids),
    db().from("agency_offers").select(OFFER_COLS).eq("agency_id", agencyId).eq("asset_id", assetId).in("lead_id", ids),
    db().from("agency_activities").select("lead_id, created_at").eq("agency_id", agencyId).in("lead_id", ids).neq("kind", "sistema").order("created_at", { ascending: false }).limit(2000),
  ]);
  const by = <T extends { lead_id: string }>(rows: T[] | null) => {
    const m = new Map<string, T[]>();
    for (const r of rows ?? []) m.set(r.lead_id, [...(m.get(r.lead_id) ?? []), r]);
    return m;
  };
  const D = by(docs), V = by(visits), O = by(offers as Offer[] | null);
  const last = new Map<string, string>();
  for (const a of acts ?? []) if (a.lead_id && !last.has(a.lead_id)) last.set(a.lead_id, a.created_at);
  return (leads ?? []).map((l) => {
    const c = (Array.isArray(l.agency_contacts) ? l.agency_contacts[0] : l.agency_contacts) as { full_name: string; email: string | null; phone: string | null } | null;
    return {
      leadId: l.id, contactId: l.contact_id, name: c?.full_name ?? "Sin nombre", email: c?.email ?? null, phone: c?.phone ?? null,
      status: l.status, source: l.source, createdAt: l.created_at, lastActivityAt: last.get(l.id) ?? null,
      docs: (D.get(l.id) ?? []).map((d) => ({ ...d, net_monthly: d.net_monthly == null ? null : Number(d.net_monthly) })) as LeadDoc[],
      visits: (V.get(l.id) ?? []).map((v) => ({ starts_at: v.starts_at, status: v.status })),
      offers: (O.get(l.id) ?? []).map((o) => ({ ...o, amount: Number(o.amount), deposit_months: o.deposit_months == null ? null : Number(o.deposit_months) })),
    };
  });
}

export type Selection = { ranked: Ranked[]; lost: number; why: string | null; ctx: SelectionContext; chosen: Ranked | null; history: Offer[] };

/** Los candidatos del inmueble ordenados, con el motivo del primero y el historial de ofertas. */
export async function selectionFor(m: Membership, a: AssetLite): Promise<Selection> {
  const [ctx, inputs] = await Promise.all([selectionContext(m.agency.id, a), candidateInputs(m.agency.id, a.id)]);
  const ranked = rankCandidates(inputs, ctx);
  const history = inputs.flatMap((c) => c.offers).sort((x, y) => y.created_at.localeCompare(x.created_at));
  return { ranked, lost: inputs.filter((c) => c.status === "perdido").length, why: whyFirst(ranked), ctx, chosen: ranked.find((r) => r.leadId === a.chosen_lead_id) ?? null, history };
}

/* ------------------------------ Ofertas ------------------------------ */

export type OfferInput = { amount: number; financing?: Financing | null; move_in?: string | null; deposit_months?: number | null; conditions?: string | null; valid_until?: string | null };

async function leadOf(m: Membership, assetId: string, leadId: string) {
  const { data } = await db().from("agency_leads").select("id, contact_id, status").eq("id", leadId).eq("asset_id", assetId).eq("agency_id", m.agency.id).maybeSingle();
  if (!data) throw new Error("Ese interesado no es de este inmueble.");
  return data;
}

const fmtEur = (n: number) => `${Math.round(n).toLocaleString("es-ES")} €`;

/** Oferta de un interesado. La anterior suya, si estaba abierta, queda superada. */
export async function addOffer(m: Membership, assetId: string, leadId: string, i: OfferInput) {
  assertWritable(m.agency);
  const lead = await leadOf(m, assetId, leadId);
  await db().from("agency_offers").update({ status: "superada" }).eq("agency_id", m.agency.id).eq("lead_id", leadId).eq("asset_id", assetId).eq("status", "abierta");
  const { data, error } = await db().from("agency_offers").insert({ agency_id: m.agency.id, asset_id: assetId, lead_id: leadId, party: "interesado", ...i, created_by: m.userId }).select("id").single();
  if (error) throw new Error(error.message);
  if (lead.status !== "oferta" && lead.status !== "ganado") await setLeadStatus(m, leadId, "oferta");
  await addActivity(m, { asset_id: assetId, lead_id: leadId, contact_id: lead.contact_id, kind: "sistema", section: "seleccion", body: `Oferta registrada: ${fmtEur(i.amount)}${i.conditions ? ` · ${i.conditions}` : ""}.` });
  return data.id as string;
}

/** Contraoferta del propietario a una oferta abierta. */
export async function counterOffer(m: Membership, offerId: string, i: OfferInput) {
  assertWritable(m.agency);
  const { data: o } = await db().from("agency_offers").select("id, asset_id, lead_id, status, party").eq("id", offerId).eq("agency_id", m.agency.id).maybeSingle();
  if (!o || o.status !== "abierta") throw new Error("Solo se puede contraofertar una oferta abierta.");
  await db().from("agency_offers").update({ status: "superada" }).eq("agency_id", m.agency.id).eq("id", offerId);
  const { error } = await db().from("agency_offers").insert({ agency_id: m.agency.id, asset_id: o.asset_id, lead_id: o.lead_id, parent_id: offerId, party: o.party === "interesado" ? "propietario" : "interesado", ...i, created_by: m.userId });
  if (error) throw new Error(error.message);
  await addActivity(m, { asset_id: o.asset_id, lead_id: o.lead_id, kind: "sistema", section: "seleccion", body: `Contraoferta ${o.party === "interesado" ? "del propietario" : "del interesado"}: ${fmtEur(i.amount)}${i.conditions ? ` · ${i.conditions}` : ""}.` });
}

/** Aceptar, rechazar o retirar una oferta abierta. Aceptar una deja superadas las demás abiertas del inmueble. */
export async function decideOffer(m: Membership, offerId: string, status: "aceptada" | "rechazada" | "retirada") {
  assertWritable(m.agency);
  const { data: o } = await db().from("agency_offers").select("id, asset_id, lead_id, status, amount").eq("id", offerId).eq("agency_id", m.agency.id).maybeSingle();
  if (!o || o.status !== "abierta") throw new Error("Esa oferta ya no está abierta.");
  const at = new Date().toISOString();
  await db().from("agency_offers").update({ status, decided_at: at, decided_by: m.userId, decided_via: "panel" }).eq("agency_id", m.agency.id).eq("id", offerId);
  if (status === "aceptada") await db().from("agency_offers").update({ status: "superada" }).eq("agency_id", m.agency.id).eq("asset_id", o.asset_id).eq("status", "abierta").neq("id", offerId);
  const word = { aceptada: "aceptada", rechazada: "rechazada", retirada: "retirada" }[status];
  await addActivity(m, { asset_id: o.asset_id, lead_id: o.lead_id, kind: "sistema", section: "seleccion", body: `Oferta de ${fmtEur(Number(o.amount))} ${word}.` });
  return o.lead_id as string;
}

/* ------------------------------ Elegir ------------------------------ */

/**
 * Elegir candidato: queda marcado en el inmueble, se vincula como inquilino o comprador (así el contrato sale con
 * sus datos) y pasa a «Oferta». Los demás no se tocan hasta que alguien decida avisarles.
 */
export async function chooseCandidate(m: Membership, a: AssetLite, leadId: string, reason: string | null) {
  assertWritable(m.agency);
  const lead = await leadOf(m, a.id, leadId);
  const at = new Date().toISOString();
  await db().from("agency_assets").update({ chosen_lead_id: leadId, chosen_at: at, chosen_by: m.userId, chosen_reason: reason?.slice(0, 500) || null, updated_at: at }).eq("agency_id", m.agency.id).eq("id", a.id);
  if (lead.contact_id) {
    const role = isRental(a.operation) ? "inquilino" : "comprador";
    const { data: linked } = await db().from("agency_asset_contacts").select("role").eq("agency_id", m.agency.id).eq("asset_id", a.id).eq("contact_id", lead.contact_id).eq("role", role).maybeSingle();
    if (!linked) await linkContact(m, a.id, lead.contact_id, role);
  }
  if (lead.status !== "oferta" && lead.status !== "ganado") await setLeadStatus(m, leadId, "oferta");
  await addActivity(m, { asset_id: a.id, lead_id: leadId, contact_id: lead.contact_id, kind: "sistema", section: "seleccion", body: `Candidato elegido${reason ? `: ${reason}` : "."}` });
}

export async function clearChoice(m: Membership, assetId: string) {
  assertWritable(m.agency);
  await db().from("agency_assets").update({ chosen_lead_id: null, chosen_at: null, chosen_by: null, chosen_reason: null }).eq("id", assetId).eq("agency_id", m.agency.id);
  await addActivity(m, { asset_id: assetId, kind: "sistema", section: "seleccion", body: "Elección de candidato deshecha." });
}

/**
 * A los que no se eligen: se marcan como perdidos («se eligió a otro candidato») y, si hay correo de la agencia
 * conectado y el interesado tiene email, se les envía el mensaje. Devuelve a quién no se ha podido escribir.
 */
export async function declineOthers(m: Membership, a: AssetLite, leadIds: string[], send: boolean) {
  assertWritable(m.agency);
  if (!a.chosen_lead_id) throw new Error("Primero elige un candidato.");
  const others = (await candidateInputs(m.agency.id, a.id)).filter((c) => leadIds.includes(c.leadId) && c.leadId !== a.chosen_lead_id && c.status !== "perdido");
  const { sendPlain } = await import("./connections");
  const where = a.title || a.address || "el inmueble";
  const manual: { name: string; email: string | null; phone: string | null; message: string }[] = [];
  let sent = 0;
  for (const c of others) {
    const message = notChosenMessage({ name: c.name, address: where, agency: m.agency.name, rental: isRental(a.operation) });
    let ok = false;
    if (send && c.email) {
      const r = await sendPlain(m.agency.id, c.email, `Sobre ${where}`, message).catch(() => false);
      ok = r === true;
      if (ok) { sent++; await addActivity(m, { asset_id: a.id, lead_id: c.leadId, contact_id: c.contactId, kind: "email", body: `Aviso de que se ha elegido a otro candidato: «${message.slice(0, 300)}»` }); }
    }
    if (!ok) manual.push({ name: c.name, email: c.email, phone: c.phone, message });
    await setLeadStatus(m, c.leadId, "perdido", "Se eligió a otro candidato");
  }
  return { closed: others.length, sent, manual };
}

/* ------------------------------ Terna para el propietario ------------------------------ */

/** Crea el enlace para que el propietario vea los candidatos elegidos y decida. */
export async function createOwnerShortlist(m: Membership, a: AssetLite, leadIds: string[], note: string | null) {
  assertWritable(m.agency);
  if (leadIds.length < 1 || leadIds.length > 5) throw new Error("Elige entre 1 y 5 candidatos para enviar al propietario.");
  const { data: owner } = await db().from("agency_asset_contacts").select("contact_id, agency_contacts(full_name, email)").eq("agency_id", m.agency.id).eq("asset_id", a.id).eq("role", "propietario").limit(1).maybeSingle();
  const token = randomBytes(18).toString("base64url");
  const { error } = await db().from("agency_owner_links").insert({
    token, agency_id: m.agency.id, asset_id: a.id, contact_id: owner?.contact_id ?? null, purpose: "seleccion", lead_ids: leadIds,
    note: note?.slice(0, 1000) || null, expires_at: new Date(Date.now() + OWNER_LINK_DAYS * 86_400_000).toISOString(), created_by: m.userId,
  });
  if (error) throw new Error(error.message);
  await addActivity(m, { asset_id: a.id, kind: "sistema", section: "seleccion", body: `Terna de ${leadIds.length} candidato${leadIds.length === 1 ? "" : "s"} preparada para el propietario.` });
  const oc = (Array.isArray(owner?.agency_contacts) ? owner?.agency_contacts[0] : owner?.agency_contacts) as { full_name: string; email: string | null } | null | undefined;
  return { link: `${publicUrl()}/propietario/${token}`, owner: oc?.full_name ?? null, ownerEmail: oc?.email ?? null };
}

export async function ownerLinks(agencyId: string, assetId: string) {
  const { data } = await db().from("agency_owner_links").select("id, token, purpose, lead_ids, decision, views, viewed_at, expires_at, revoked_at, created_at").eq("agency_id", agencyId).eq("asset_id", assetId).order("created_at", { ascending: false }).limit(10);
  return (data ?? []) as { id: string; token: string; purpose: string; lead_ids: string[]; decision: OwnerDecision | null; views: number; viewed_at: string | null; expires_at: string; revoked_at: string | null; created_at: string }[];
}

export type OwnerDecision = { lead_id: string | null; alias: string | null; comment: string | null; at: string };

/** Lo que ve el propietario: datos mínimos de cada candidato de la terna, ordenados por la agencia. */
export async function ownerShortlist(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const { data: l } = await db().from("agency_owner_links").select("id, token, agency_id, asset_id, purpose, lead_ids, note, decision, views, expires_at, revoked_at, agencies(name, brand_color, logo_url, contact_phone, contact_email), agency_assets(id, agency_id, operation, price, title, address, chosen_lead_id), agency_contacts(full_name)").eq("token", token).maybeSingle();
  if (!l || l.purpose !== "seleccion") return null;
  const agency = (Array.isArray(l.agencies) ? l.agencies[0] : l.agencies) as { name: string; brand_color: string | null; logo_url: string | null; contact_phone: string | null; contact_email: string | null };
  const asset = (Array.isArray(l.agency_assets) ? l.agency_assets[0] : l.agency_assets) as AssetLite;
  const owner = (Array.isArray(l.agency_contacts) ? l.agency_contacts[0] : l.agency_contacts) as { full_name: string } | null;
  const [ctx, inputs] = await Promise.all([selectionContext(l.agency_id, asset), candidateInputs(l.agency_id, l.asset_id)]);
  const rental = isRental(asset.operation);
  const ranked = rankCandidates(inputs.filter((c) => (l.lead_ids as string[]).includes(c.leadId)), ctx).map((r) => ownerView(r, rental));
  const expired = !!l.revoked_at || new Date(l.expires_at) < new Date();
  if (!expired) await db().from("agency_owner_links").update({ views: (l.views ?? 0) + 1, viewed_at: new Date().toISOString() }).eq("agency_id", l.agency_id).eq("id", l.id);
  return {
    id: l.id as string, agency, owner: owner?.full_name ?? null, rental, price: ctx.price, multiple: ctx.incomeMultiple ?? 3,
    where: asset.title || asset.address || "el inmueble", note: l.note as string | null, candidates: ranked as OwnerCandidate[],
    decision: l.decision as OwnerDecision | null, expired, agencyId: l.agency_id as string, assetId: l.asset_id as string,
  };
}

/** El propietario elige (o pide hablarlo). Queda en el expediente, en el registro y avisa al equipo. */
export async function ownerDecide(token: string, leadId: string | null, comment: string | null) {
  const s = await ownerShortlist(token);
  if (!s || s.expired) throw new Error("Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.");
  if (s.decision) throw new Error("Ya nos has dado tu decisión. Si quieres cambiarla, llámanos.");
  const pick = leadId ? s.candidates.find((c) => c.leadId === leadId) : null;
  if (leadId && !pick) throw new Error("Ese candidato no está en la lista.");
  const decision: OwnerDecision = { lead_id: pick?.leadId ?? null, alias: pick?.alias ?? null, comment: comment?.trim().slice(0, 800) || null, at: new Date().toISOString() };
  await db().from("agency_owner_links").update({ decision }).eq("agency_id", s.agencyId).eq("id", s.id);
  const body = pick ? `El propietario prefiere a ${pick.alias}${decision.comment ? `: «${decision.comment}»` : "."}` : `El propietario prefiere hablarlo antes de decidir${decision.comment ? `: «${decision.comment}»` : "."}`;
  await db().from("agency_activities").insert({ agency_id: s.agencyId, asset_id: s.assetId, lead_id: pick?.leadId ?? null, kind: "sistema", actor: "sistema", section: "seleccion", done_at: decision.at, body });
  await audit({ agencyId: s.agencyId, actor: "sistema", action: "propietario.decision", label: pick ? `Prefiere a ${pick.alias}` : "Prefiere hablarlo", entity: "inmueble", entityId: s.assetId, via: "sistema" });
  await notifyTeam(s.agencyId, s.assetId, `owner-decision-${s.id}`, pick ? `El propietario ha elegido candidato en ${s.where}` : `El propietario quiere hablar de los candidatos de ${s.where}`, body, `/panel/inmuebles/${s.assetId}?vista=candidatos`);
}

/** Aviso directo a todo el equipo (sin esperar a la revisión periódica). */
export async function notifyTeam(agencyId: string, assetId: string | null, key: string, title: string, body: string, href: string) {
  const { data: members } = await db().from("agency_members").select("user_id").eq("agency_id", agencyId);
  const rows = (members ?? []).map((x) => ({ agency_id: agencyId, user_id: x.user_id, asset_id: assetId, kind: "revision", level: "info", title: title.slice(0, 200), body: body.slice(0, 600), href, dedupe_key: key }));
  if (!rows.length) return;
  // aislado: cada aviso se construye arriba con el agency_id de la agencia
  const { data, error } = await db().from("agency_notifications").upsert(rows, { onConflict: "user_id,dedupe_key", ignoreDuplicates: true }).select("user_id");
  if (error) { console.error("avisos", error.message); return; }
  if (data?.length) await deliverPending({ userIds: data.map((d) => d.user_id) }).catch((e) => console.error("avisos", e));
}

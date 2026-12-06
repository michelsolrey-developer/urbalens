import "server-only";
/** Visitas en jornadas: horario de la agencia, enlace de reserva por interesado y reservas. */
import { randomBytes } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { availableDays, DEFAULT_VISIT_SETTINGS, type VisitSettings } from "./visits-core";
import { canManage, type Membership } from "./service";

const db = () => createAdminClient();

/** URL pública de la web (dominio propio cuando lo haya; si no, el de producción de Vercel). */
export function publicUrl() {
  return process.env.NEXT_PUBLIC_SITE_URL || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");
}

export async function getVisitSettings(agencyId: string): Promise<VisitSettings> {
  const { data } = await db().from("agency_visit_settings").select("days, start_time, end_time, slot_minutes, max_per_day").eq("agency_id", agencyId).maybeSingle();
  return data ? { ...data, start_time: String(data.start_time).slice(0, 5), end_time: String(data.end_time).slice(0, 5) } as VisitSettings : DEFAULT_VISIT_SETTINGS;
}

export async function saveVisitSettings(m: Membership, s: VisitSettings) {
  if (!canManage(m)) throw new Error("Solo el propietario o un administrador puede cambiar el horario de visitas.");
  if (!s.days.length) throw new Error("Elige al menos un día de visitas.");
  if (s.start_time >= s.end_time) throw new Error("La hora de fin debe ser posterior a la de inicio.");
  const { error } = await db().from("agency_visit_settings").upsert({ agency_id: m.agency.id, ...s, updated_at: new Date().toISOString() });
  if (error) throw new Error(error.message);
}

/** Enlace de reserva para un interesado y un inmueble (se reutiliza mientras no caduque). */
export async function visitLink(agencyId: string, leadId: string, assetId: string) {
  const { data: cur } = await db().from("agency_visit_links").select("token").eq("lead_id", leadId).eq("asset_id", assetId).gt("expires_at", new Date().toISOString()).limit(1).maybeSingle();
  const token = cur?.token ?? randomBytes(18).toString("base64url");
  if (!cur) await db().from("agency_visit_links").insert({ token, agency_id: agencyId, lead_id: leadId, asset_id: assetId });
  return `${publicUrl()}/visita/${token}`;
}

export async function linkContext(token: string) {
  if (!/^[A-Za-z0-9_-]{20,40}$/.test(token)) return null;
  const { data: l } = await db().from("agency_visit_links").select("token, agency_id, lead_id, asset_id, expires_at, agencies(name, brand_color, logo_url, contact_phone), agency_assets(title, address), agency_leads(contact_id, agency_contacts(full_name))").eq("token", token).maybeSingle();
  if (!l) return null;
  const one = <X,>(x: X | X[] | null) => (Array.isArray(x) ? x[0] : x) ?? null;
  const ag = one(l.agencies as never) as { name: string; brand_color: string | null; logo_url: string | null; contact_phone: string | null } | null;
  const asset = one(l.agency_assets as never) as { title: string | null; address: string | null } | null;
  const lead = one(l.agency_leads as never) as { contact_id: string | null; agency_contacts: { full_name: string } | { full_name: string }[] | null } | null;
  const contact = lead ? one(lead.agency_contacts) : null;
  const { data: booked } = await db().from("agency_visit_bookings").select("starts_at").eq("lead_id", l.lead_id).eq("asset_id", l.asset_id).eq("status", "reservada").gte("starts_at", new Date().toISOString()).limit(1).maybeSingle();
  return { ...l, agency: ag, asset, contactName: contact?.full_name ?? null, contactId: lead?.contact_id ?? null, expired: new Date(l.expires_at) < new Date(), booked: booked?.starts_at ?? null };
}

export async function slotsFor(agencyId: string, assetId: string, now = new Date()) {
  const [settings, { data: taken }] = await Promise.all([
    getVisitSettings(agencyId),
    db().from("agency_visit_bookings").select("starts_at, asset_id").eq("agency_id", agencyId).eq("status", "reservada").gte("starts_at", now.toISOString()).limit(2000),
  ]);
  return availableDays({ settings, now, takenAgency: (taken ?? []).map((t) => t.starts_at), takenAsset: (taken ?? []).filter((t) => t.asset_id === assetId).map((t) => t.starts_at) });
}

/** Reserva desde el enlace: solo huecos que sigan libres; crea la visita en la agenda y avanza la oportunidad. */
export async function book(token: string, startsAt: string) {
  const ctx = await linkContext(token);
  if (!ctx || ctx.expired) throw new Error("Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.");
  if (ctx.booked) throw new Error("Ya tienes una visita reservada para este piso.");
  const days = await slotsFor(ctx.agency_id, ctx.asset_id);
  const iso = new Date(startsAt).toISOString();
  if (!days.some((d) => d.slots.includes(iso))) throw new Error("Ese hueco ya no está libre. Elige otro.");
  const { data: act } = await db().from("agency_activities").insert({ agency_id: ctx.agency_id, lead_id: ctx.lead_id, contact_id: ctx.contactId, asset_id: ctx.asset_id, kind: "visita", actor: "ia", due_at: iso, body: `Visita con ${ctx.contactName ?? "el interesado"} (reservada por el interesado desde su enlace)` }).select("id").single();
  const { error } = await db().from("agency_visit_bookings").insert({ agency_id: ctx.agency_id, lead_id: ctx.lead_id, asset_id: ctx.asset_id, starts_at: iso, activity_id: act?.id ?? null });
  if (error) {
    if (act?.id) await db().from("agency_activities").delete().eq("id", act.id);
    throw new Error(error.code === "23505" ? "Alguien acaba de reservar ese hueco. Elige otro." : error.message);
  }
  await db().from("agency_leads").update({ status: "visita", stage_changed_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("id", ctx.lead_id).in("status", ["nuevo", "contactado"]);
  return iso;
}

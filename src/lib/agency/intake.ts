import "server-only";
import { z } from "zod";
import { askClaude, parseJsonObject } from "@/lib/ai/claude";
import { createAdminClient } from "@/lib/supabase/admin";
import { madridDay, madridDayStartIso } from "@/lib/time";
import { addAssets, assertWritable, type Membership } from "./service";
import { addActivity, createContact, createLead, findDuplicates, linkContact } from "./crm";
import { IntakeSchema, intakePrompt, madridAt, type Intake, type IntakeRole } from "./intake-core";

export type ContactMatch = { id: string; full_name: string; email: string | null; phone: string | null };

/**
 * Entiende lo que el agente ha escrito o dictado. El texto es contenido del usuario: va delimitado
 * y nunca se trata como instrucciones. Devuelve también si el contacto ya existe (por teléfono o email).
 */
export async function understandIntake(m: Membership, text: string, role: IntakeRole | null): Promise<{ draft: Intake; contact: ContactMatch | null }> {
  const now = new Date();
  const today = madridDay(now);
  const weekday = now.toLocaleDateString("es-ES", { weekday: "long", timeZone: "Europe/Madrid" });
  const out = await askClaude({
    system: intakePrompt(today, weekday, role),
    prompt: `<texto_del_agente>\n${text.slice(0, 4000)}\n</texto_del_agente>`,
    maxTokens: 2000,
    effort: "low",
  });
  const parsed = IntakeSchema.safeParse(parseJsonObject(out));
  if (!parsed.success) throw new Error("No he podido entender el texto. Escríbelo de otra forma o rellena los datos a mano.");
  const draft = { ...parsed.data, rol: parsed.data.rol ?? role };
  const dups = await findDuplicates(m.agency.id, { email: draft.email, phone: draft.telefono });
  return { draft, contact: (dups[0] as ContactMatch | undefined) ?? null };
}

/** Lo que el agente confirma en la segunda pantalla (todo editable). */
export const IntakeCreate = z.object({
  contact: z.object({
    id: z.string().uuid().nullish(),
    full_name: z.string().trim().min(2, "Escribe el nombre del contacto.").max(160),
    phone: z.string().trim().max(40).nullish(),
    email: z.string().trim().max(160).nullish(),
    role: z.enum(["propietario", "comprador", "inquilino", "otro"]),
  }),
  asset: z.object({
    ref: z.string().regex(/^[0-9A-Z]{20}$/).nullish(),
    address: z.string().trim().min(5).max(200),
    floor: z.string().trim().max(10).nullish(),
    door: z.string().trim().max(10).nullish(),
    operation: z.enum(["venta", "alquiler"]),
    price: z.number().positive().max(100_000_000).nullish(),
  }).nullish(),
  lead: z.object({
    kind: z.enum(["propietario", "comprador", "inquilino"]),
    budget: z.number().positive().max(100_000_000).nullish(),
    zone: z.string().trim().max(120).nullish(),
  }).nullish(),
  visit: z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), time: z.string().regex(/^\d{2}:\d{2}$/).nullish(), body: z.string().trim().max(300) }).nullish(),
  note: z.string().trim().max(1000).nullish(),
});
export type IntakeCreateInput = z.infer<typeof IntakeCreate>;

/**
 * Crea (o enlaza, si ya existían) el contacto, el inmueble, la oportunidad y la visita.
 * Devuelve a dónde ir después: la ficha del inmueble si lo hay; si no, la del contacto.
 */
export async function createFromIntake(m: Membership, i: IntakeCreateInput): Promise<{ assetId: string | null; contactId: string; created: { asset: boolean; contact: boolean } }> {
  assertWritable(m.agency);
  const db = createAdminClient();

  // Contacto: el que eligió el agente, o uno nuevo (si aparece un duplicado, se usa ese).
  let contactId = i.contact.id ?? null, newContact = false;
  if (contactId) {
    const { data } = await db.from("agency_contacts").select("id, roles").eq("agency_id", m.agency.id).eq("id", contactId).maybeSingle();
    if (!data) throw new Error("Ese contacto ya no existe.");
    if (!(data.roles ?? []).includes(i.contact.role)) await db.from("agency_contacts").update({ roles: [...new Set([...(data.roles ?? []), i.contact.role])] }).eq("agency_id", m.agency.id).eq("id", contactId);
  } else {
    const r = await createContact(m, { full_name: i.contact.full_name, phone: i.contact.phone, email: i.contact.email, roles: [i.contact.role], source: "alta rápida", legal_basis: "precontractual" });
    contactId = r.contact?.id ?? r.duplicates[0]?.id ?? null;
    newContact = !!r.contact;
    if (!contactId) throw new Error("No se ha podido crear el contacto.");
  }

  // Inmueble: si ya está en la cartera (misma referencia catastral), se enlaza en lugar de duplicarlo.
  let assetId: string | null = null, newAsset = false;
  if (i.asset) {
    if (i.asset.ref) {
      const { data } = await db.from("agency_assets").select("id").eq("agency_id", m.agency.id).eq("ref_catastral", i.asset.ref).maybeSingle();
      assetId = data?.id ?? null;
    }
    if (!assetId) {
      const { ids } = await addAssets(m.agency.id, [{ address: i.asset.address, ref_catastral: i.asset.ref ?? null, floor: i.asset.floor ?? null, door: i.asset.door ?? null, operation: i.asset.operation, price: i.asset.price ?? null }], { source: "alta rápida", agentId: m.userId });
      assetId = ids[0] ?? null;
      newAsset = !!assetId;
      if (!assetId && i.asset.ref) {
        const { data } = await db.from("agency_assets").select("id").eq("agency_id", m.agency.id).eq("ref_catastral", i.asset.ref).maybeSingle();
        assetId = data?.id ?? null;
      }
    }
    if (assetId && i.contact.role !== "otro") await linkContact(m, assetId, contactId, i.contact.role).catch(() => {});
  }

  const leadId = i.lead ? await createLead(m, { contact_id: contactId, asset_id: assetId, kind: i.lead.kind, budget: i.lead.budget ?? null, zone: i.lead.zone ?? null, needs: i.note ?? null, source: "alta rápida" }) : null;
  if (i.visit) {
    await addActivity(m, { contact_id: contactId, asset_id: assetId, lead_id: leadId, kind: "visita", body: i.visit.body || "Visita", due_at: madridAt(madridDayStartIso(i.visit.day), i.visit.time ?? null) });
  }
  if (i.note && !leadId) await addActivity(m, { contact_id: contactId, asset_id: assetId, kind: "nota", body: i.note });
  return { assetId, contactId, created: { asset: newAsset, contact: newContact } };
}

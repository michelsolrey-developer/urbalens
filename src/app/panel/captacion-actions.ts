"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/agency/audit";
import { getAssetForMember } from "@/lib/agency/service";
import { setLeadStatus } from "@/lib/agency/crm";
import { addOwner, createProposal, markMandate, revokeProposal } from "@/lib/agency/captacion";
import { proposalMessage } from "@/lib/agency/captacion-core";
import { lredirect } from "@/i18n/server";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const money = (v: string) => { const n = Number(v.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
async function run(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try { return (await fn()) ?? { ok: true }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

/** Alta rápida de un propietario: contacto, inmueble en captación y oportunidad. Lleva a preparar su propuesta. */
export async function addOwnerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("captacion.alta", "/panel/captacion");
  let assetId: string;
  try {
    ({ assetId } = await addOwner(m, {
      name: str(fd, "name"), email: str(fd, "email") || null, phone: str(fd, "phone") || null,
      address: str(fd, "address"), floor: str(fd, "floor") || null, door: str(fd, "door") || null,
      operation: str(fd, "operation"), source: str(fd, "source") || null, notes: str(fd, "notes") || null,
    }));
  } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo dar de alta." }; }
  revalidatePath("/panel/captacion");
  return lredirect(`/panel/inmuebles/${assetId}?generar=1&vista=propuesta`);
}

export async function proposalAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const assetId = str(fd, "asset_id");
    const m = await requireMember("propuesta.crear", `/panel/inmuebles/${assetId}?vista=propuesta`, { entity: "inmueble", id: assetId });
    const a = await getAssetForMember(m, assetId);
    if (!a) throw new Error("Inmueble no encontrado.");
    const r = await createProposal(m, a, {
      price: money(str(fd, "price")), priceNote: str(fd, "price_note") || null, fee: str(fd, "fee") || null,
      plan: str(fd, "plan").split(/\n+/), note: str(fd, "note") || null,
    });
    revalidatePath(`/panel/inmuebles/${assetId}`);
    revalidatePath("/panel/captacion");
    const text = proposalMessage({ owner: r.owner?.full_name ?? null, agency: m.agency.name, address: a.title || a.address || "tu inmueble", link: r.link, operation: r.operation });
    return { ok: true, message: "Propuesta lista. Envíasela al propietario:", data: { link: r.link, text, email: r.owner?.email ?? null } };
  });
}

export async function revokeProposalAction(fd: FormData) {
  const assetId = str(fd, "asset_id");
  const m = await requireMember("propuesta.revocar", `/panel/inmuebles/${assetId}?vista=propuesta`, { entity: "inmueble", id: assetId });
  await revokeProposal(m, str(fd, "id"));
  revalidatePath(`/panel/inmuebles/${assetId}`);
}

const STAGES = ["nuevo", "contactado", "visita", "oferta", "perdido"] as const;

/** Mover una oportunidad de captación de fase. «Encargo firmado» tiene su propia acción (pide permiso de aprobar). */
export async function captStageAction(fd: FormData) {
  const leadId = str(fd, "lead_id");
  const to = str(fd, "status");
  if (to === "ganado") {
    const m = await requireMember("captacion.encargo", "/panel/captacion", { entity: "oportunidad", id: leadId });
    await markMandate(m, leadId);
  } else if ((STAGES as readonly string[]).includes(to)) {
    const m = await requireMember("captacion.fase", "/panel/captacion", { entity: "oportunidad", id: leadId });
    await setLeadStatus(m, leadId, to as (typeof STAGES)[number], to === "perdido" ? str(fd, "reason") || "No quiere encargarlo ahora" : null);
  }
  revalidatePath("/panel/captacion");
}

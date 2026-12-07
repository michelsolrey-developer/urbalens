"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireMember } from "@/lib/agency/audit";
import { getAssetForMember } from "@/lib/agency/service";
import { addOffer, chooseCandidate, clearChoice, counterOffer, createOwnerShortlist, declineOthers, decideOffer } from "@/lib/agency/selection";
import { ownerShortlistMessage, isRental } from "@/lib/agency/selection-core";
import type { ActionKey } from "@/lib/agency/audit-core";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const money = (v: string) => { const n = Number(v.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")); return Number.isFinite(n) && n > 0 ? n : null; };
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable();

async function withAsset(key: ActionKey, fd: FormData) {
  const assetId = str(fd, "asset_id");
  const m = await requireMember(key, `/panel/inmuebles/${assetId}?vista=candidatos`, { entity: "inmueble", id: assetId });
  const a = await getAssetForMember(m, assetId);
  if (!a) throw new Error("Inmueble no encontrado.");
  return { m, a };
}
const done = (assetId: string) => revalidatePath(`/panel/inmuebles/${assetId}`);
async function run(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try { return (await fn()) ?? { ok: true }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

function offerInput(fd: FormData) {
  const amount = money(str(fd, "amount"));
  if (!amount) throw new Error("Escribe el importe de la oferta.");
  const fin = str(fd, "financing");
  return {
    amount,
    financing: (["contado", "hipoteca_aprobada", "hipoteca_en_estudio", "sin_definir"].includes(fin) ? fin : null) as "contado" | "hipoteca_aprobada" | "hipoteca_en_estudio" | "sin_definir" | null,
    move_in: date.parse(str(fd, "move_in") || null),
    deposit_months: money(str(fd, "deposit_months")),
    conditions: str(fd, "conditions").slice(0, 1000) || null,
    valid_until: date.parse(str(fd, "valid_until") || null),
  };
}

export async function addOfferAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, a } = await withAsset("oferta.registrar", fd);
    await addOffer(m, a.id, str(fd, "lead_id"), offerInput(fd));
    done(a.id);
    return { ok: true, message: "Oferta registrada." };
  });
}

export async function counterOfferAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, a } = await withAsset("oferta.contraofertar", fd);
    await counterOffer(m, str(fd, "offer_id"), offerInput(fd));
    done(a.id);
    return { ok: true, message: "Contraoferta registrada." };
  });
}

export async function decideOfferAction(fd: FormData) {
  const { m, a } = await withAsset("oferta.decidir", fd);
  const st = str(fd, "status");
  await decideOffer(m, str(fd, "offer_id"), st === "aceptada" ? "aceptada" : st === "retirada" ? "retirada" : "rechazada");
  done(a.id);
}

export async function chooseAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, a } = await withAsset("candidato.elegir", fd);
    await chooseCandidate(m, a, str(fd, "lead_id"), str(fd, "reason") || null);
    done(a.id);
    return { ok: true, message: "Candidato elegido. Ya puedes preparar el contrato con sus datos." };
  });
}

export async function clearChoiceAction(fd: FormData) {
  const { m, a } = await withAsset("candidato.deshacer", fd);
  await clearChoice(m, a.id);
  done(a.id);
}

export async function declineOthersAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, a } = await withAsset("candidato.descartar", fd);
    const r = await declineOthers(m, a, fd.getAll("lead_ids").map(String), fd.get("send") === "1");
    done(a.id);
    return { ok: true, message: r.closed ? `${r.closed} candidatura${r.closed === 1 ? "" : "s"} cerrada${r.closed === 1 ? "" : "s"}${r.sent ? `; ${r.sent} avisada${r.sent === 1 ? "" : "s"} por correo` : ""}.` : "No había nadie más a quien avisar.", data: { manual: r.manual } };
  });
}

export async function shortlistAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, a } = await withAsset("propietario.terna", fd);
    const ids = fd.getAll("lead_ids").map(String).filter(Boolean);
    const r = await createOwnerShortlist(m, a, ids, str(fd, "note") || null);
    done(a.id);
    const message = ownerShortlistMessage({ owner: r.owner, address: a.title || a.address || "el inmueble", agency: m.agency.name, count: ids.length, link: r.link, rental: isRental(a.operation) });
    return { ok: true, message: "Enlace listo. Envíaselo al propietario:", data: { link: r.link, text: message, email: r.ownerEmail } };
  });
}


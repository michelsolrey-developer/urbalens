"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/agency/audit";
import { checkId } from "@/lib/agency/buildings";
import { assertWritable } from "@/lib/agency/service";
import { assignAsset, assignBuilding, createClient, draftClientReport, prevMonth, saveClientReport, sendClientPortal, sendClientReport, updateClient } from "@/lib/agency/clients";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
async function run(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try { return (await fn()) ?? { ok: true }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}
const fields = (fd: FormData) => ({ kind: str(fd, "kind"), name: str(fd, "name"), taxId: str(fd, "tax_id"), contactId: str(fd, "contact_id") || null, email: str(fd, "email"), phone: str(fd, "phone"), feeType: str(fd, "fee_type"), feeValue: str(fd, "fee_value"), notes: str(fd, "notes") });

/** Alta de un cliente; desde la ficha de un inmueble o edificio, se le asigna en el mismo paso. */
export async function createClientAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = "";
  const back = str(fd, "back");
  const r = await run(async () => {
    const m = await requireMember("cliente.crear", "/panel/clientes", { entity: "cliente" });
    const out = await createClient(m, { ...fields(fd), assetIds: fd.getAll("asset_id").map(String), buildingIds: fd.getAll("building_id").map(String) });
    id = out.id;
    revalidatePath("/panel/clientes");
    if (back) revalidatePath(back);
  });
  if (r.error) return r;
  // Desde otra ficha se queda donde estaba; desde la lista, abre la ficha del cliente nuevo.
  if (back.startsWith("/panel/inmuebles/") || back.startsWith("/panel/edificios/")) return { ok: true, message: "Cliente creado y asignado." };
  redirect(`/panel/clientes/${id}`);
}

export async function updateClientAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = checkId(str(fd, "client_id"), "el cliente");
    const m = await requireMember("cliente.editar", `/panel/clientes/${id}`, { entity: "cliente", id });
    await updateClient(m, id, fields(fd));
    revalidatePath(`/panel/clientes/${id}`);
    return { ok: true, message: "Datos del cliente guardados." };
  });
}

/** Cambia el cliente de un inmueble o de un edificio (todas sus unidades). */
export async function assignClientAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const assetId = str(fd, "asset_id"), buildingId = str(fd, "building_id");
    const target = assetId ? `/panel/inmuebles/${checkId(assetId, "el inmueble")}` : `/panel/edificios/${checkId(buildingId)}`;
    const m = await requireMember("cliente.asignar", target, { entity: assetId ? "inmueble" : "edificio", id: assetId || buildingId });
    const c = str(fd, "client_id");
    const clientId = c ? checkId(c, "el cliente") : null;
    const r = assetId ? await assignAsset(m, assetId, clientId) : await assignBuilding(m, buildingId, clientId);
    revalidatePath(target);
    revalidatePath("/panel/clientes");
    return { ok: true, message: r.client ? `Ahora es de ${r.client.name}.` : "Ya no tiene cliente." };
  });
}

export async function sendPortalAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = checkId(str(fd, "client_id"), "el cliente");
    const m = await requireMember("cliente.portal", `/panel/clientes/${id}`, { entity: "cliente", id });
    const r = await sendClientPortal(m, id);
    revalidatePath(`/panel/clientes/${id}`);
    return { ok: true, message: r.sent ? `Enlace enviado a ${r.email}.` : r.email ? "No hemos podido enviar el correo: copia el enlace y mándaselo tú." : "El cliente no tiene correo: copia el enlace y mándaselo tú.", data: { link: r.link } };
  });
}

export async function draftClientReportAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = checkId(str(fd, "client_id"), "el cliente");
    const m = await requireMember("cliente.informe", `/panel/clientes/${id}`, { entity: "cliente", id });
    assertWritable(m.agency);
    const period = str(fd, "period") || prevMonth();
    await draftClientReport(m.agency, id, period);
    revalidatePath(`/panel/clientes/${id}`);
    return { ok: true, message: "Borrador preparado. Revísalo antes de enviarlo." };
  });
}

/** Guarda el borrador o, con «enviar», lo aprueba y lo envía al cliente. */
export async function clientReportAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = checkId(str(fd, "report_id"), "el informe");
    const clientId = checkId(str(fd, "client_id"), "el cliente");
    const send = str(fd, "intent") === "enviar";
    const draft = String(fd.get("draft") ?? "");
    const m = await requireMember(send ? "cliente.enviar_informe" : "cliente.informe", `/panel/clientes/${clientId}`, { entity: "informe", id });
    if (!send) { await saveClientReport(m, id, draft); revalidatePath(`/panel/clientes/${clientId}`); return { ok: true, message: "Borrador guardado." }; }
    const r = await sendClientReport(m, id, draft);
    revalidatePath(`/panel/clientes/${clientId}`);
    return { ok: true, message: r.sent ? `Informe enviado a ${r.email}.` : "Informe marcado como enviado. No había correo para mandarlo: cópialo y envíaselo tú.", data: r.sent ? undefined : { text: r.text } };
  });
}

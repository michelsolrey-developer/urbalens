"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/agency/audit";
import { addIncident, addRentUpdate, draftOwnerReport, ownerPortal, recordPayment, saveReport, sendReport, updateIncident } from "@/lib/agency/rentals";
import type { IncidentStatus } from "@/lib/agency/rentals-core";
import type { ActionKey } from "@/lib/agency/audit-core";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (v: string) => { if (!v) return null; const n = Number(v.replace(/\s/g, "").replace(/\.(?=\d{3}(\D|$))/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);

async function member(key: ActionKey, fd: FormData) {
  const id = str(fd, "contract_id");
  const m = await requireMember(key, `/panel/alquileres/${id}`, { entity: "contrato", id });
  return { m, id };
}
const done = (id: string) => { revalidatePath(`/panel/alquileres/${id}`); revalidatePath("/panel/alquileres"); };
async function run(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try { return (await fn()) ?? { ok: true }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

export async function paymentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, id } = await member("alquiler.cobro", fd);
    const period = str(fd, "period");
    const paid = num(str(fd, "paid"));
    if (!/^\d{4}-\d{2}/.test(period) || paid == null || paid < 0) throw new Error("Indica el mes y el importe cobrado.");
    await recordPayment(m, id, { period, paid, paidAt: isDate(str(fd, "paid_at")) ? str(fd, "paid_at") : null, note: str(fd, "note") || null });
    done(id);
    return { ok: true, message: "Cobro guardado." };
  });
}

export async function rentUpdateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, id } = await member("alquiler.actualizar", fd);
    const pct = num(str(fd, "pct"));
    const effective = str(fd, "effective");
    const index = str(fd, "index");
    if (pct == null) throw new Error("Escribe el porcentaje que has consultado.");
    if (!isDate(effective)) throw new Error("Indica desde qué fecha se aplica.");
    if (!["ipc", "irav", "pactado", "otro"].includes(index)) throw new Error("Elige el índice.");
    const r = await addRentUpdate(m, id, { pct, index: index as "ipc" | "irav" | "pactado" | "otro", ref: str(fd, "ref") || null, effective });
    done(id);
    const eur = (n: number) => `${n.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
    const text = `Hola:\n\nComo prevé el contrato de ${r.where}, la renta se actualiza a partir del ${effective.split("-").reverse().join("/")} según ${index === "pactado" ? "lo pactado" : index.toUpperCase()} (${pct.toLocaleString("es-ES")} %${str(fd, "ref") ? `, ${str(fd, "ref")}` : ""}).\n\nRenta actual: ${eur(r.old)}\nNueva renta: ${eur(r.next)}\n\nCualquier duda, aquí estamos.\n\nUn saludo,\n${m.agency.name}`;
    return { ok: true, message: `Nueva renta: ${eur(r.next)}. Avisa al inquilino por escrito:`, data: { text } };
  });
}

export async function incidentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, id } = await member("incidencia.crear", fd);
    const by = str(fd, "reported_by");
    await addIncident(m, id, { title: str(fd, "title"), description: str(fd, "description") || null, reportedBy: (["inquilino", "propietario", "agencia"].includes(by) ? by : "inquilino") as "inquilino", urgency: str(fd, "urgency") === "urgente" ? "urgente" : "normal" });
    done(id);
    return { ok: true, message: "Incidencia abierta." };
  });
}

const STATUSES: IncidentStatus[] = ["abierta", "aprobacion", "aprobada", "rechazada", "en_curso", "resuelta"];

export async function incidentUpdateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, id } = await member("incidencia.editar", fd);
    const st = str(fd, "status") as IncidentStatus;
    const r = await updateIncident(m, str(fd, "incident_id"), {
      status: STATUSES.includes(st) && st !== "aprobada" && st !== "rechazada" ? st : undefined,
      supplier: fd.has("supplier") ? str(fd, "supplier") || null : undefined,
      estimate: fd.has("estimate") ? num(str(fd, "estimate")) : undefined,
      final: fd.has("final") ? num(str(fd, "final")) : undefined,
      payer: fd.has("payer") ? str(fd, "payer") || null : undefined,
    });
    done(id);
    if (r.notice) return { ok: true, message: r.notice.sent ? "Supera tu umbral: se ha pedido el visto bueno al propietario por correo." : "Supera tu umbral: pide el visto bueno al propietario con este mensaje:", data: r.notice.sent ? {} : { text: r.notice.text, email: r.notice.email } };
    return { ok: true, message: "Incidencia actualizada." };
  });
}

export async function portalAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const assetId = str(fd, "asset_id");
    const { m, id } = await member("propietario.portal", fd);
    const r = await ownerPortal(m, assetId);
    done(id);
    return { ok: true, message: r.created ? "Portal creado. Envíale el enlace al propietario:" : "Este es el enlace de su portal:", data: { link: r.link } };
  });
}

export async function draftReportAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, id } = await member("informe.preparar", fd);
    const period = str(fd, "period");
    if (!/^\d{4}-\d{2}-01$/.test(period)) throw new Error("Elige el mes.");
    const r = await draftOwnerReport(m.agency, id, period);
    done(id);
    return { ok: true, message: r.ai ? "Borrador listo. Revísalo antes de aprobarlo." : "La IA no está disponible: te dejamos el borrador con la plantilla. Revísalo antes de aprobarlo." };
  });
}

export async function saveReportAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const approve = str(fd, "approve") === "1";
    const { m, id } = await member(approve ? "informe.aprobar" : "informe.preparar", fd);
    await saveReport(m, str(fd, "report_id"), str(fd, "draft"), approve);
    done(id);
    return { ok: true, message: approve ? "Informe aprobado. Ya puedes enviarlo." : "Cambios guardados." };
  });
}

export async function sendReportAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const { m, id } = await member("informe.enviar", fd);
    const r = await sendReport(m, str(fd, "report_id"));
    done(id);
    return r.sent ? { ok: true, message: "Informe enviado al propietario." } : { ok: true, message: "Sin correo conectado: envíaselo tú con este texto (ya lo hemos marcado como enviado).", data: { text: r.text, email: r.email } };
  });
}

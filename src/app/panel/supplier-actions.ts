"use server";
import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/agency/audit";
import { saveSupplier, setSupplierActive } from "@/lib/messaging/service";
import type { Channel } from "@/lib/messaging/messaging-core";
import type { ActionState } from "./actions";

const PATH = "/panel/proveedores";
const UUID = /^[0-9a-f-]{36}$/i;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const fee = (v: string) => { if (!v) return null; const n = Number(v.replace(/\s|€/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
const CHANNELS: Channel[] = ["enlace", "whatsapp", "email"];

async function run(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try { return (await fn()) ?? { ok: true }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

/** Alta o edición de un proveedor. Con `id` edita; sin él, lo da de alta. */
export async function saveSupplierAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id");
    if (id && !UUID.test(id)) throw new Error("Proveedor no encontrado.");
    const m = await requireMember(id ? "proveedor.editar" : "proveedor.crear", PATH, { entity: "proveedor", id: id || undefined });
    const channel = str(fd, "channel") as Channel;
    await saveSupplier(m, {
      name: str(fd, "name"),
      company: str(fd, "company") || null,
      trades: fd.getAll("trades").map(String),
      zones: str(fd, "zones").split(/[,;\n]/),
      phone: str(fd, "phone") || null,
      email: str(fd, "email") || null,
      channel: CHANNELS.includes(channel) ? channel : "enlace",
      fee: fee(str(fd, "fee")),
      notes: str(fd, "notes") || null,
    }, id || undefined);
    revalidatePath(PATH);
    return { ok: true, message: id ? "Cambios guardados." : "Proveedor añadido." };
  });
}

/** Pausar o reactivar: un proveedor pausado no aparece en las sugerencias, pero conserva su historial. */
export async function toggleSupplierAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = str(fd, "id");
    if (!UUID.test(id)) throw new Error("Proveedor no encontrado.");
    const m = await requireMember("proveedor.editar", PATH, { entity: "proveedor", id });
    const active = str(fd, "active") === "1";
    await setSupplierActive(m, id, active);
    revalidatePath(PATH);
    return { ok: true, message: active ? "Proveedor reactivado." : "Proveedor pausado." };
  });
}

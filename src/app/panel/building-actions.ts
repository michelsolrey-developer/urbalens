"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/agency/audit";
import { requireMembership } from "@/lib/agency/service";
import { addUnits, assignToBuilding, checkId, createBuilding, findParcel, missingUnits, splitRooms, updateBuilding, type Parcel, type ParcelUnit } from "@/lib/agency/buildings";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (v: string) => { if (!v) return null; const n = Number(v.replace(/\s/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
async function run(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try { return (await fn()) ?? { ok: true }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

/** Busca la finca en el Catastro (solo lectura) para elegir unidades en «Nuevo edificio». */
export async function findParcelAction(query: string): Promise<{ parcel?: Parcel; error?: string }> {
  const m = await requireMembership("/panel/inmuebles?ver=edificios");
  try { return { parcel: await findParcel(m.agency.id, String(query ?? "").slice(0, 200)) }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

/** Unidades de la finca que aún no están en el edificio (para «Añadir unidades»). */
export async function missingUnitsAction(buildingId: string): Promise<{ units?: ParcelUnit[]; error?: string }> {
  const m = await requireMembership("/panel/inmuebles?ver=edificios");
  try { return { units: (await missingUnits(m.agency.id, checkId(buildingId))).units }; } catch (e) { return { error: e instanceof Error ? e.message : String(e) }; }
}

export async function createBuildingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  let id = "";
  const r = await run(async () => {
    const m = await requireMember("edificio.crear", "/panel/inmuebles?ver=edificios", { entity: "edificio" });
    const out = await createBuilding(m, { query: str(fd, "query"), refs: fd.getAll("ref").map(String), name: str(fd, "name") || null, clientId: str(fd, "client_id") || null });
    id = out.id;
    revalidatePath("/panel/inmuebles");
  });
  if (r.error) return r;
  redirect(`/panel/edificios/${id}`);
}

export async function addUnitsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = checkId(str(fd, "building_id"));
    const m = await requireMember("edificio.crear", `/panel/edificios/${id}`, { entity: "edificio", id });
    const r = await addUnits(m, id, fd.getAll("ref").map(String));
    revalidatePath(`/panel/edificios/${id}`);
    const n = r.created + r.joined;
    return { ok: true, message: `${n} ${n === 1 ? "unidad añadida" : "unidades añadidas"} al edificio.` };
  });
}

export async function updateBuildingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const id = checkId(str(fd, "building_id"));
    const m = await requireMember("edificio.editar", `/panel/edificios/${id}`, { entity: "edificio", id });
    await updateBuilding(m, id, { name: str(fd, "name"), admin_name: str(fd, "admin_name"), admin_phone: str(fd, "admin_phone"), admin_email: str(fd, "admin_email"), ite_last: str(fd, "ite_last"), ite_result: str(fd, "ite_result"), ite_next: str(fd, "ite_next"), notes: str(fd, "notes") });
    revalidatePath(`/panel/edificios/${id}`);
    return { ok: true, message: "Datos del edificio guardados." };
  });
}

export async function assignBuildingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const assetId = checkId(str(fd, "asset_id"), "el inmueble");
    const m = await requireMember("edificio.editar", `/panel/inmuebles/${assetId}`, { entity: "inmueble", id: assetId });
    const b = str(fd, "building_id");
    const r = await assignToBuilding(m, assetId, b ? checkId(b) : null);
    revalidatePath(`/panel/inmuebles/${assetId}`);
    return { ok: true, message: r.building ? `Unido a ${r.building.name}.` : "Ya no está en ningún edificio." };
  });
}

export async function splitRoomsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return run(async () => {
    const assetId = checkId(str(fd, "asset_id"), "el inmueble");
    const m = await requireMember("edificio.habitaciones", `/panel/inmuebles/${assetId}`, { entity: "inmueble", id: assetId });
    const names = fd.getAll("room_name").map(String), m2s = fd.getAll("room_m2").map(String), rents = fd.getAll("room_rent").map(String);
    if (names.length > 12) throw new Error("Pon entre 2 y 12 habitaciones.");
    const r = await splitRooms(m, assetId, names.map((name, k) => ({ name, m2: num(m2s[k] ?? ""), rent: num(rents[k] ?? "") })));
    revalidatePath(`/panel/inmuebles/${assetId}`);
    return { ok: true, message: `${r.ids.length} habitaciones creadas. Cada una tendrá su contrato y sus cobros.` };
  });
}

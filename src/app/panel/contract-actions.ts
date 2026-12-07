"use server";
import { requireMember } from "@/lib/agency/audit";
import { lredirect } from "@/i18n/server";
import { revalidatePath } from "next/cache";
import { getAssetForMember } from "@/lib/agency/service";
import { createContract, getContract, saveContractBody, saveContractData, setContractStatus, validateContract } from "@/lib/contracts/service";
import type { ContractData, DepositData, RentalData } from "@/lib/contracts/model";
import type { ActionState } from "./actions";

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const num = (v: string) => { if (!v) return null; const n = Number(v.replace(/\./g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
const bool = (fd: FormData, k: string) => fd.get(k) === "on";
const path = (assetId: string, id: string) => `/panel/inmuebles/${assetId}/contratos/${id}`;

export async function createContractAction(fd: FormData) {
  const m = await requireMember("contrato.crear", "/panel");
  const assetId = str(fd, "asset_id");
  const kind = str(fd, "kind") === "arras" ? "arras" : "alquiler";
  if (!(await getAssetForMember(m, assetId))) return lredirect("/panel/inmuebles");
  const amount = num(str(fd, "amount"));
  const start = /^\d{4}-\d{2}-\d{2}$/.test(str(fd, "start")) ? str(fd, "start") : null;
  const id = await createContract(m, assetId, kind, { amount, start });
  return lredirect(path(assetId, id));
}

function dataFrom(kind: "alquiler" | "arras", fd: FormData): ContractData {
  const ids = (k: string) => fd.getAll(k).map(String).filter(Boolean);
  if (kind === "alquiler") {
    const d: RentalData = {
      arrendadores: ids("arrendadores"), arrendatarios: ids("arrendatarios"), avalistas: ids("avalistas"),
      arrendador_persona_juridica: bool(fd, "arrendador_persona_juridica"),
      renta_mensual: num(str(fd, "renta_mensual")), dia_pago: Math.min(10, Math.max(1, num(str(fd, "dia_pago")) ?? 5)),
      inicio: str(fd, "inicio") || null, duracion_anos: Math.max(0, Math.round(num(str(fd, "duracion_anos")) ?? 5)),
      fianza_meses: num(str(fd, "fianza_meses")) ?? 1, garantia_adicional_meses: num(str(fd, "garantia_adicional_meses")) ?? 0,
      gastos_comunidad: str(fd, "gastos_comunidad") === "arrendatario" ? "arrendatario" : "arrendador",
      ibi: str(fd, "ibi") === "arrendatario" ? "arrendatario" : "arrendador",
      mobiliario: str(fd, "mobiliario").slice(0, 2000), mascotas: bool(fd, "mascotas"), obras_arrendatario: bool(fd, "obras_arrendatario"),
      zona_tensionada: bool(fd, "zona_tensionada"), indice_referencia: num(str(fd, "indice_referencia")), gran_tenedor: bool(fd, "gran_tenedor"),
      condiciones_particulares: str(fd, "condiciones_particulares").slice(0, 4000),
    };
    return d;
  }
  const d: DepositData = {
    vendedores: ids("vendedores"), compradores: ids("compradores"),
    precio: num(str(fd, "precio")), importe_arras: num(str(fd, "importe_arras")),
    tipo_arras: str(fd, "tipo_arras") === "confirmatorias" ? "confirmatorias" : "penitenciales",
    fecha_limite_escritura: str(fd, "fecha_limite_escritura") || null, notaria: str(fd, "notaria").slice(0, 200),
    cargas_texto: str(fd, "cargas_texto").slice(0, 2000), cancelar_cargas: bool(fd, "cancelar_cargas"),
    condiciones_particulares: str(fd, "condiciones_particulares").slice(0, 4000),
    complejidad: { herencia: bool(fd, "cx_herencia"), proindiviso: bool(fd, "cx_proindiviso"), menores: bool(fd, "cx_menores"), sociedad: bool(fd, "cx_sociedad"), no_residente: bool(fd, "cx_no_residente"), ocupado: bool(fd, "cx_ocupado") },
  };
  return d;
}

export async function saveContractDataAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contrato.editar", "/panel");
  const c = await getContract(m, str(fd, "id"));
  if (!c) return { error: "Contrato no encontrado." };
  try {
    const checks = await saveContractData(m, c, dataFrom(c.kind, fd));
    revalidatePath(path(c.asset_id, c.id));
    const reds = checks.filter((x) => x.level === "red").length;
    return { ok: true, message: reds ? `Datos guardados. Quedan ${reds} comprobación(es) en rojo.` : "Datos guardados. Ya puedes pedir al agente que redacte el contrato." };
  } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo guardar." }; }
}

export async function saveContractBodyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contrato.editar", "/panel");
  const c = await getContract(m, str(fd, "id"));
  if (!c) return { error: "Contrato no encontrado." };
  try { await saveContractBody(m, c, String(fd.get("body") ?? "")); } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo guardar." }; }
  revalidatePath(path(c.asset_id, c.id));
  return { ok: true, message: "Texto guardado. Vuelve a marcar la revisión para validar." };
}

export async function validateContractAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const m = await requireMember("contrato.validar", "/panel");
  const c = await getContract(m, str(fd, "id"));
  if (!c) return { error: "Contrato no encontrado." };
  const checked = Object.fromEntries(fd.getAll("check").map((k) => [String(k), true]));
  try { await validateContract(m, c, checked); } catch (e) { return { error: e instanceof Error ? e.message : "No se pudo validar." }; }
  revalidatePath(path(c.asset_id, c.id));
  return { ok: true, message: "Contrato validado." };
}

export async function contractStatusAction(fd: FormData) {
  const m = await requireMember("contrato.estado", "/panel");
  const c = await getContract(m, str(fd, "id"));
  if (!c) return;
  const s = str(fd, "status");
  if (s === "borrador" || s === "firmado" || s === "anulado") await setContractStatus(m, c, s);
  revalidatePath(path(c.asset_id, c.id));
}

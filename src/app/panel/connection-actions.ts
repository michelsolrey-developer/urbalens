"use server";
import { requireMember } from "@/lib/agency/audit";
import { revalidatePath } from "next/cache";
import { canManage } from "@/lib/agency/service";
import { disconnect } from "@/lib/agency/connections";

/** Desconecta un correo: revoca el permiso en Google y borra el token. Solo propietarios y administradores. */
export async function disconnectAction(fd: FormData) {
  const m = await requireMember("conexion.quitar", "/panel/ajustes/correo");
  if (!canManage(m)) return;
  await disconnect(m, String(fd.get("id") ?? ""));
  revalidatePath("/panel/ajustes/correo");
}

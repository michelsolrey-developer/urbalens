"use server";
import { headers } from "next/headers";
import { acceptPlan } from "@/lib/agency/arrears";
import { limited } from "@/lib/rate-limit";

export type PlanState = { error?: string; ok?: boolean };

/** El inquilino acepta el plan de pagos desde su enlace, sin cuenta. */
export async function acceptPlanAction(_: PlanState, fd: FormData): Promise<PlanState> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
  if (await limited("ownerLink", ip)) return { error: "Demasiados intentos. Prueba en unos minutos." };
  if (fd.get("agree") !== "on") return { error: "Marca la casilla para confirmar que aceptas las cuotas." };
  try {
    await acceptPlan(String(fd.get("token") ?? ""));
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : "No se ha podido guardar. Prueba otra vez o llama a la inmobiliaria." }; }
}

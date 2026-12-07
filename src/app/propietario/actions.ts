"use server";
import { headers } from "next/headers";
import { ownerDecide } from "@/lib/agency/selection";
import { limited } from "@/lib/rate-limit";

export type OwnerState = { error?: string; ok?: boolean };

/** El propietario elige candidato (o pide hablarlo) desde su enlace, sin cuenta. */
export async function ownerDecideAction(_: OwnerState, fd: FormData): Promise<OwnerState> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
  if (await limited("ownerLink", ip)) return { error: "Demasiados intentos. Prueba en unos minutos." };
  const pick = String(fd.get("lead_id") ?? "");
  try {
    await ownerDecide(String(fd.get("token") ?? ""), pick && pick !== "hablar" ? pick : null, String(fd.get("comment") ?? "") || null);
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : "No se ha podido guardar tu respuesta." }; }
}

/** El propietario aprueba o rechaza un presupuesto desde su portal. */
export async function ownerIncidentAction(_: OwnerState, fd: FormData): Promise<OwnerState> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
  if (await limited("ownerLink", ip)) return { error: "Demasiados intentos. Prueba en unos minutos." };
  const { ownerIncidentDecision } = await import("@/lib/agency/rentals");
  try {
    await ownerIncidentDecision(String(fd.get("token") ?? ""), String(fd.get("incident_id") ?? ""), fd.get("approved") === "1", String(fd.get("comment") ?? "") || null);
    return { ok: true };
  } catch (e) { return { error: e instanceof Error ? e.message : "No se ha podido guardar tu respuesta." }; }
}

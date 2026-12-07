"use server";
import { headers } from "next/headers";
import { respondProposal } from "@/lib/agency/captacion";
import { limited } from "@/lib/rate-limit";

export type ProposalState = { error?: string; ok?: "llamar" | "encargar" | "ahora_no" };

/** El propietario responde a la propuesta desde su enlace, sin cuenta. */
export async function respondProposalAction(_: ProposalState, fd: FormData): Promise<ProposalState> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
  if (await limited("ownerLink", ip)) return { error: "Demasiados intentos. Prueba en unos minutos." };
  const kind = String(fd.get("kind") ?? "");
  if (kind !== "llamar" && kind !== "encargar" && kind !== "ahora_no") return { error: "Elige una opción." };
  try {
    await respondProposal(String(fd.get("token") ?? ""), kind, String(fd.get("comment") ?? "") || null, String(fd.get("phone") ?? "") || null);
    return { ok: kind };
  } catch (e) { return { error: e instanceof Error ? e.message : "No se ha podido guardar tu respuesta." }; }
}

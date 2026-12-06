"use server";
import { headers } from "next/headers";
import { after } from "next/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { book, cancelBooking } from "@/lib/agency/visits";
import { runDue } from "@/lib/jobs/all";
import { limited } from "@/lib/rate-limit";

export type BookState = { error?: string; at?: string };

/** Reserva de una visita desde el enlace del interesado (sin cuenta). */
export async function bookAction(_: BookState, fd: FormData): Promise<BookState> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
  if (await limited("visitBooking", ip)) return { error: "Demasiados intentos. Prueba en unos minutos." };
  try {
    const at = await book(String(fd.get("token") ?? ""), String(fd.get("at") ?? ""));
    after(() => runDue({ budgetMs: 30_000 }).catch((e) => console.error("trabajos", e)));
    return { at };
  } catch (e) { return { error: e instanceof Error ? e.message : "No se ha podido reservar." }; }
}

/** Cancelar (o cambiar) la visita desde el enlace: libera el hueco y vuelve a mostrar los huecos libres. */
export async function cancelVisitAction(fd: FormData) {
  const token = String(fd.get("token") ?? "");
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
  if (await limited("visitBooking", ip)) return;
  await cancelBooking(token).catch(() => {});
  revalidatePath(`/visita/${token}`);
  redirect(`/visita/${encodeURIComponent(token)}?hecho=${fd.get("hecho") === "cancelar" ? "cancelar" : "cambiar"}`);
}

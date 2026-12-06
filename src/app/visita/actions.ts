"use server";
import { headers } from "next/headers";
import { book } from "@/lib/agency/visits";
import { limited } from "@/lib/rate-limit";

export type BookState = { error?: string; at?: string };

/** Reserva de una visita desde el enlace del interesado (sin cuenta). */
export async function bookAction(_: BookState, fd: FormData): Promise<BookState> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || "anon";
  if (await limited("visitBooking", ip)) return { error: "Demasiados intentos. Prueba en unos minutos." };
  try { return { at: await book(String(fd.get("token") ?? ""), String(fd.get("at") ?? "")) }; } catch (e) { return { error: e instanceof Error ? e.message : "No se ha podido reservar." }; }
}

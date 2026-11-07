"use server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireBackoffice } from "@/lib/backoffice/server";

const id = (fd: FormData) => String(fd.get("id") ?? "").replace(/[^0-9a-f-]/gi, "");

/** Marca un error como resuelto (si vuelve a pasar, se reabre solo). */
export async function resolveErrorAction(fd: FormData) {
  await requireBackoffice();
  await createAdminClient().from("app_errors").update({ resolved_at: new Date().toISOString() }).eq("id", id(fd));
  revalidatePath("/backoffice", "layout");
}

export async function reopenErrorAction(fd: FormData) {
  await requireBackoffice();
  await createAdminClient().from("app_errors").update({ resolved_at: null }).eq("id", id(fd));
  revalidatePath("/backoffice", "layout");
}

/** Borra los errores resueltos (limpieza). */
export async function purgeResolvedAction() {
  await requireBackoffice();
  await createAdminClient().from("app_errors").delete().not("resolved_at", "is", null);
  revalidatePath("/backoffice", "layout");
}

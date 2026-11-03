import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { FREE_REPORTS, type AccountType } from "./accounts-core";

/** Tipo de cuenta guardado; null si la persona aún no lo ha fijado. */
export async function getAccountType(userId: string): Promise<AccountType | null> {
  const { data } = await createAdminClient().from("profiles").select("account_type").eq("id", userId).maybeSingle();
  return (data?.account_type as AccountType | null) ?? null;
}

/**
 * Fija el tipo la primera vez y devuelve el definitivo. Si ya tenía otro, no lo cambia:
 * un email es de particular o de agencia, nunca de los dos.
 */
export async function claimAccountType(userId: string, wanted: AccountType): Promise<AccountType> {
  const current = await getAccountType(userId);
  if (current) return current;
  const db = createAdminClient();
  await db.from("profiles").upsert({ id: userId, account_type: wanted }, { onConflict: "id" });
  return wanted;
}

/** Informes completos que le quedan a un particular en la cuenta de prueba. */
export async function reportsLeft(userId: string): Promise<number> {
  const { count } = await createAdminClient().from("reports").select("id", { count: "exact", head: true }).eq("user_id", userId).not("unlocked_at", "is", null);
  return Math.max(0, FREE_REPORTS - (count ?? 0));
}

export const PARTICULAR_ONLY = "Esta es una cuenta de agencia. Los informes de particulares se crean con otro email; desde el panel puedes generar los de tu cartera.";
export const AGENCY_ONLY = "Esta es una cuenta de particular. Para usar la plataforma de agencias, entra con otro email.";

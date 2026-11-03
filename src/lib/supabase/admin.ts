import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Cliente con la clave secreta: salta RLS. Solo en el servidor, para escribir
 * informes, cachés y datos de referencia. Nunca lo importes desde un componente de cliente.
 */
export function createAdminClient() {
  return createClient(env.supabaseUrl(), env.supabaseSecretKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

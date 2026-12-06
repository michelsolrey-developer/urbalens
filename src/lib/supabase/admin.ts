import "server-only";
import { createClient } from "@supabase/supabase-js";
import { env } from "@/lib/env";

/**
 * Cliente con la clave secreta: salta RLS. Solo en el servidor, para escribir
 * informes, cachés y datos de referencia. Nunca lo importes desde un componente de cliente.
 */
const real = () => createClient(env.supabaseUrl(), env.supabaseSecretKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

export function createAdminClient(): ReturnType<typeof real> {
  // Datos de prueba en local (UL_FIXTURES=1): nunca en producción.
  if (process.env.NODE_ENV !== "production" && process.env.UL_FIXTURES === "1") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@/lib/dev/fixtures/fake").fakeClient() as ReturnType<typeof real>;
  }
  return real();
}

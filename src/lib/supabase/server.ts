import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { env } from "@/lib/env";

/** Cliente con la sesión del usuario (respeta RLS). Para Server Components, acciones y rutas. */
const real = async () => {
  const cookieStore = await cookies();
  return createServerClient(env.supabaseUrl(), env.supabasePublishableKey(), {
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Llamado desde un Server Component: el refresco de sesión lo hace el proxy.
        }
      },
    },
  });
};

export async function createClient(): Promise<Awaited<ReturnType<typeof real>>> {
  // Datos de prueba en local (UL_FIXTURES=1): nunca en producción.
  if (process.env.NODE_ENV !== "production" && process.env.UL_FIXTURES === "1") {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require("@/lib/dev/fixtures/fake").fakeClient() as Awaited<ReturnType<typeof real>>;
  }
  return real();
}

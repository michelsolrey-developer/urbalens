import type { Instrumentation } from "next";

/** Errores no controlados del servidor (páginas, acciones y rutas de la API) → backoffice. */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const e = err as Error & { digest?: string };
  const { logError } = await import("@/lib/backoffice/server");
  await logError({
    source: "servidor",
    message: `${e?.name && e.name !== "Error" ? `${e.name}: ` : ""}${e?.message ?? String(err)}`,
    stack: e?.stack ?? null,
    path: request.path,
    digest: e?.digest ?? null,
    userAgent: [request.headers["user-agent"]].flat()[0] ?? null,
  }).catch(() => {});
  void context;
};

import { env } from "@/lib/env";

/** «rapido»: tareas cortas y repetidas (Haiku). «completo»: redactar y razonar (Sonnet). Cambiable por variables de entorno. */
export type Tier = "rapido" | "completo";
export const modelFor = (tier: Tier = "completo") => (tier === "rapido" ? env.anthropicFastModel() : env.anthropicModel());

/** Si el modelo rápido rechaza la petición (400: opción no admitida; 404: modelo no disponible), se repite con el completo. */
export const retryOnFull = (tier: Tier | undefined, e: unknown) => tier === "rapido" && [400, 404].includes(Number((e as { status?: number })?.status));


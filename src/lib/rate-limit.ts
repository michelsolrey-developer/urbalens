import "server-only";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Límites por hora (o por la ventana indicada). Son generosos: frenan abusos, no el uso normal. */
export const LIMITS = {
  reportCreate: { limit: 20, window: 3600 },     // crear informes sin cuenta, por IP
  locate: { limit: 60, window: 3600 },           // buscar una dirección en el Catastro, por IP
  agent: { limit: 150, window: 3600 },           // mensajes al agente, por persona
  assistant: { limit: 150, window: 3600 },       // asistente de la vivienda, por persona
  reader: { limit: 60, window: 3600 },           // lector de documentos y actas (particulares), por persona
  files: { limit: 400, window: 3600 },           // archivos leídos por la IA, por agencia
  writer: { limit: 80, window: 3600 },           // anuncios, respuestas y contratos, por agencia
  uploadLink: { limit: 60, window: 3600 },       // subidas por un enlace de propietario, por enlace
  feed: { limit: 240, window: 3600 },            // lecturas del feed de portales, por agencia
  clientError: { limit: 60, window: 3600 },      // errores enviados por el navegador, por IP
  usage: { limit: 900, window: 3600 },           // páginas vistas apuntadas, por persona
  notifications: { limit: 300, window: 3600 },   // marcar avisos y activar dispositivos, por persona
  visitBooking: { limit: 20, window: 3600 },      // reservas de visita desde el enlace, por IP
  photos: { limit: 10, window: 3600 },           // análisis de fotos del anuncio (particulares), por persona
  understand: { limit: 40, window: 3600 },       // entender una petición de informe dictada o escrita, por IP
  funnel: { limit: 300, window: 3600 },          // pasos del embudo de particulares, por IP
  checklist: { limit: 600, window: 3600 },       // guardar listas de visita y firma, por persona
  ownerLink: { limit: 30, window: 3600 },        // respuestas del propietario desde su enlace, por IP
  linkPrepare: { limit: 60, window: 3600 },      // subidas preparadas desde un enlace público (subir, poder), por enlace
} as const;

export const RATE_LIMITED = "Has hecho muchas peticiones seguidas. Espera unos minutos y vuelve a intentarlo.";

/** IP del cliente detrás del proxy de Vercel. */
export function clientIp(req: Request): string {
  return req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "desconocida";
}

/**
 * ¿Puede hacer otra petición? Si la base de datos falla, deja pasar (mejor no bloquear a nadie por error).
 * Devuelve la respuesta 429 lista si se ha pasado del límite.
 */
export async function limited(kind: keyof typeof LIMITS, who: string): Promise<NextResponse | null> {
  const { limit, window } = LIMITS[kind];
  try {
    const { data, error } = await createAdminClient().rpc("rate_hit", { p_key: `${kind}:${who}`, p_window_seconds: window, p_limit: limit });
    if (error) { console.error("rate limit", error.message); return null; }
    return data === false ? NextResponse.json({ error: RATE_LIMITED }, { status: 429, headers: { "Retry-After": String(window) } }) : null;
  } catch (e) {
    console.error("rate limit", e);
    return null;
  }
}

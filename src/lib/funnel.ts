/**
 * Embudo anónimo de particulares: en qué paso se queda la gente y cuánto tarda en generarse un informe.
 * Sin usuario, IP ni dirección. Se envía con sendBeacon para no retrasar nada ni perderse al cambiar de página.
 */
export const FUNNEL_STEPS = [
  "buscar_ok", "buscar_error", "informe_generado", "informe_error", "vista_previa",
  "desbloqueo", "compartir", "pdf", "lista_marcada", "nota_visita",
] as const;
export type FunnelStep = (typeof FUNNEL_STEPS)[number];

export function track(step: FunnelStep, extra: { kind?: "compra" | "alquiler"; ms?: number } = {}) {
  if (typeof window === "undefined") return;
  try {
    const body = JSON.stringify({
      step,
      ...extra,
      ms: extra.ms != null ? Math.round(extra.ms) : undefined,
      lang: document.documentElement.lang === "en" ? "en" : "es",
      device: matchMedia("(max-width: 700px)").matches ? "movil" : "escritorio",
    });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/evento", blob)) fetch("/api/evento", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  } catch { /* medir nunca debe romper la página */ }
}

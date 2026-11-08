import type { MetadataRoute } from "next";

/** Para añadir Urbalens a la pantalla de inicio (en iPhone, necesario para recibir avisos push). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Urbalens",
    short_name: "Urbalens",
    description: "Expedientes, alertas y agentes de IA para inmobiliarias.",
    start_url: "/panel",
    scope: "/",
    display: "standalone",
    background_color: "#FBFBF9",
    theme_color: "#0F5B57",
    lang: "es",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

import localFont from "next/font/local";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";

/**
 * Fuentes servidas desde el propio dominio (sin Google Fonts: no se envía la IP de cada visita a terceros).
 * Instrument Serif para titulares; Geist y Geist Mono para el resto.
 */
export const display = localFont({
  src: [
    { path: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "../../node_modules/@fontsource/instrument-serif/files/instrument-serif-latin-400-italic.woff2", weight: "400", style: "italic" },
  ],
  variable: "--font-display",
  display: "swap",
  fallback: ["Iowan Old Style", "Georgia", "serif"],
});

export const fontVars = `${display.variable} ${GeistSans.variable} ${GeistMono.variable}`;

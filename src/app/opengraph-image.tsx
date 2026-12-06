import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";

/** La tarjeta al compartir cualquier página de la web que no tenga la suya. */
export const alt = "Urbalens: el informe de un piso antes de visitarlo";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const SERIF = new URL("../assets/og/instrument-serif-latin-400-normal.woff", import.meta.url);
const SANS = new URL("../assets/og/instrument-sans-latin-400-normal.woff", import.meta.url);

export default async function Image() {
  const [serif, sans] = await Promise.all([readFile(SERIF), readFile(SANS)]);
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#FBFBF9", color: "#111413", fontFamily: "Sans" }}>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: 44 }}>Urbalens<span style={{ color: "#0F5B57" }}>.</span></div>
        <div style={{ display: "flex", fontFamily: "Serif", fontSize: 92, lineHeight: 1.02, letterSpacing: -1.5, maxWidth: 980 }}>El informe de un piso antes de visitarlo.</div>
        <div style={{ display: "flex", fontSize: 30, color: "#5E6461" }}>Datos de registros oficiales, con la fuente de cada uno.</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Serif", data: serif, weight: 400, style: "normal" }, { name: "Sans", data: sans, weight: 400, style: "normal" }] },
  );
}

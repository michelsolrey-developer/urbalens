import { readFile } from "node:fs/promises";
import { ImageResponse } from "next/og";
import { createAdminClient } from "@/lib/supabase/admin";
import { goVerdict, type GoLevel, type PhotoFinding } from "@/lib/report/advisor";
import { readableAddress } from "@/lib/report/address";
import type { ReportInput, ReportSections } from "@/lib/report/types";

/**
 * La tarjeta que se ve al compartir el enlace de un informe (WhatsApp, correo…): dirección y veredicto, con la marca.
 * Solo lo que ya enseña la vista previa gratuita; nada del informe completo.
 */
export const alt = "Informe de Urbalens";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const UUID = /^[0-9a-f-]{36}$/i;
const TONE: Record<GoLevel, { fg: string; bg: string; word: string }> = {
  adelante: { fg: "#1D7A4A", bg: "#E3F2E9", word: "A favor" },
  aclara: { fg: "#9A6200", bg: "#FBF0DA", word: "Atención" },
  para: { fg: "#A33A2C", bg: "#F8E4E0", word: "Problema" },
  descarta: { fg: "#A33A2C", bg: "#F8E4E0", word: "Problema" },
  sin_datos: { fg: "#5E6461", bg: "#F1F2EF", word: "Sin datos" },
};

// Tipos de @fontsource (licencia OFL) copiados junto al código para que entren en el paquete de Vercel.
// Rutas escritas enteras: así Next las detecta y las incluye.
const SERIF = new URL("../../../assets/og/instrument-serif-latin-400-normal.woff", import.meta.url);
const SANS = new URL("../../../assets/og/instrument-sans-latin-400-normal.woff", import.meta.url);
const SANS_BOLD = new URL("../../../assets/og/instrument-sans-latin-600-normal.woff", import.meta.url);

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [serif, sans, sansBold] = await Promise.all([
    readFile(SERIF), readFile(SANS), readFile(SANS_BOLD),
  ]);
  let address = "El informe de un piso antes de visitarlo";
  let place: string | null = null;
  let verdict: { title: string; level: GoLevel } | null = null;
  if (UUID.test(id)) {
    const { data: r } = await createAdminClient().from("reports").select("input, sections, photo_review, properties(address)").eq("id", id).maybeSingle();
    if (r) {
      const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { address: string | null } | null;
      const input = r.input as ReportInput;
      const a = readableAddress(p?.address ?? input.query);
      address = a.line; place = a.place;
      const go = goVerdict(r.sections as ReportSections, input, "es", ((r.photo_review as { findings?: PhotoFinding[] } | null)?.findings) ?? []);
      verdict = { title: go.title, level: go.level };
    }
  }
  const tone = verdict ? TONE[verdict.level] : null;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: "64px 72px", background: "#FBFBF9", color: "#111413", fontFamily: "Sans" }}>
        <div style={{ display: "flex", alignItems: "baseline", fontFamily: "Serif", fontSize: 44 }}>Urbalens<span style={{ color: "#0F5B57" }}>.</span></div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontFamily: "Serif", fontSize: address.length > 38 ? 64 : 80, lineHeight: 1.04, letterSpacing: -1 }}>{address}</div>
          {place && <div style={{ fontSize: 30, color: "#5E6461", marginTop: 14 }}>{place}</div>}
        </div>
        {verdict && tone ? (
          <div style={{ display: "flex", alignItems: "center", gap: 20, padding: "24px 30px", borderRadius: 24, background: tone.bg }}>
            <div style={{ display: "flex", fontSize: 24, fontWeight: 600, color: "#FFFFFF", background: tone.fg, padding: "8px 16px", borderRadius: 999 }}>{tone.word}</div>
            <div style={{ display: "flex", fontFamily: "Serif", fontSize: 44, lineHeight: 1.1, flex: 1 }}>{verdict.title}</div>
          </div>
        ) : (
          <div style={{ display: "flex", fontSize: 30, color: "#5E6461" }}>Datos oficiales y la fuente de cada uno.</div>
        )}
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Serif", data: serif, weight: 400, style: "normal" },
        { name: "Sans", data: sans, weight: 400, style: "normal" },
        { name: "Sans", data: sansBold, weight: 600, style: "normal" },
      ],
    },
  );
}

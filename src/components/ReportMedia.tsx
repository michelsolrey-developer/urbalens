"use client";
import { useState } from "react";
import { useLang } from "@/i18n/client";
import type { MediaItem } from "@/lib/report/media-core";

const src = (id: string, kind: string, capa?: string) => `/api/informe/${id}/imagen?tipo=${kind}${capa ? `&capa=${capa}` : ""}`;

/**
 * Imágenes oficiales del piso: fachada del Catastro y parcela vista desde el aire (vista aérea del IGN con las lindes
 * del Catastro encima). Si un servicio no tiene la imagen, esa pieza desaparece sin dejar hueco.
 */
export function ReportGallery({ reportId, items }: { reportId: string; items: MediaItem[] }) {
  const lang = useLang();
  const l = (x: [string, string]) => (lang === "en" ? x[1] : x[0]);
  const [gone, setGone] = useState<Set<string>>(new Set());
  const hide = (k: string) => setGone((g) => new Set(g).add(k));
  const show = items.filter((i) => (i.kind === "fachada" || i.kind === "parcela") && !gone.has(i.kind));
  if (!show.length) return null;
  return (
    <div className={`rp-media n${show.length}`}>
      {show.map((i) => (
        <figure key={i.kind} className={`rp-shot ${i.kind}`}>
          <div className="rp-shot-img">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(reportId, i.kind)} alt={l(i.label)} loading="eager" decoding="async" onError={() => hide(i.kind)} />
            {i.kind === "parcela" && <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="lines" src={src(reportId, i.kind, "lineas")} alt="" aria-hidden="true" loading="eager" onLoad={(e) => e.currentTarget.classList.add("ok")} onError={(e) => { e.currentTarget.style.display = "none"; }} />
              <span className="pin" aria-hidden="true" />
            </>}
          </div>
          <figcaption><b>{l(i.label)}</b><span>{i.source}</span></figcaption>
        </figure>
      ))}
    </div>
  );
}

/** Vistas aéreas antiguas de la zona: cómo era la manzana antes. Las que el servicio no tiene, no salen. */
export function ReportTimeline({ reportId, items }: { reportId: string; items: MediaItem[] }) {
  const lang = useLang();
  const [gone, setGone] = useState<Set<string>>(new Set());
  const hist = items.filter((i) => i.year && !gone.has(i.kind));
  if (!hist.length) return null;
  const now: MediaItem = { kind: "aerea", year: lang === "en" ? "Today" : "Hoy", label: ["Hoy", "Today"], source: "PNOA © IGN" };
  return (
    <>
      <div className="rp-time" role="list">
        {[...hist, now].map((i) => (
          <figure key={i.kind} role="listitem">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src(reportId, i.kind)} alt={lang === "en" ? i.label[1] : i.label[0]} loading="lazy" decoding="async" onError={() => setGone((g) => new Set(g).add(i.kind))} />
            <figcaption>{i.year}</figcaption>
          </figure>
        ))}
      </div>
      <p className="rp-note">{hist[0].source}. {lang === "en" ? "Today's view: PNOA © IGN." : "Vista actual: PNOA © IGN."}</p>
    </>
  );
}

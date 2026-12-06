"use client";
import { useRef, useState } from "react";
import { useLRouter, useT } from "@/i18n/client";

type Photo = { data: string; mediaType: "image/jpeg"; preview: string };

/** Reduce la foto en el navegador (lado largo de 1.024 px, JPEG): sube rápido y cabe en una sola petición. */
async function shrink(file: File): Promise<Photo> {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
  const url = c.toDataURL("image/jpeg", 0.78);
  return { data: url.split(",")[1], mediaType: "image/jpeg", preview: url };
}

/**
 * Fotos del anuncio: quien pidió el informe las sube y la IA señala lo que se ve (humedades, estado, luz, reformas).
 * Las fotos no se guardan; lo que se ve entra en el veredicto «¿Sigo adelante?».
 */
export function ListingPhotos({ reportId, signedIn, done }: { reportId: string; signedIn: boolean; done: number | null }) {
  const t = useT();
  const router = useLRouter();
  const input = useRef<HTMLInputElement>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [busy, setBusy] = useState<"prep" | "send" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function add(files: FileList | null) {
    if (!files?.length) return;
    setBusy("prep"); setError(null);
    try {
      const next = await Promise.all([...files].filter((f) => f.type.startsWith("image/")).slice(0, 8 - photos.length).map(shrink));
      setPhotos((p) => [...p, ...next].slice(0, 8));
    } catch { setError(t("No hemos podido abrir alguna foto. Prueba con JPG o PNG.", "We couldn't open a photo. Try JPG or PNG.")); }
    setBusy(null);
    if (input.current) input.current.value = "";
  }

  async function send() {
    setBusy("send"); setError(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/fotos`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ photos: photos.map(({ data, mediaType }) => ({ data, mediaType })) }) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? t("No hemos podido revisar las fotos.", "We couldn't check the photos."));
      setPhotos([]);
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(null);
  }

  if (!signedIn) return <p className="rp-note">{t("Entra en tu cuenta para subir las fotos del anuncio.", "Log in to upload the listing photos.")}</p>;
  return (
    <div className="lp">
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => add(e.target.files)} />
      {!!photos.length && (
        <ol className="lp-grid" aria-label={t("Fotos que vas a enviar", "Photos you're sending")}>
          {photos.map((p, i) => (
            <li key={i}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.preview} alt={t(`Foto ${i + 1}`, `Photo ${i + 1}`)} />
              <span className="lp-n">{i + 1}</span>
              <button type="button" className="lp-x" onClick={() => setPhotos((ps) => ps.filter((_, j) => j !== i))} aria-label={t(`Quitar la foto ${i + 1}`, `Remove photo ${i + 1}`)} disabled={!!busy}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
              </button>
            </li>
          ))}
        </ol>
      )}
      <div className="lp-actions">
        {photos.length < 8 && <button type="button" className={`btn ${photos.length ? "ghost" : "acc"}`} onClick={() => input.current?.click()} disabled={!!busy}>
          {busy === "prep" ? t("Preparando…", "Preparing…") : photos.length ? t("Añadir más", "Add more") : done ? t("Revisar otras fotos", "Check other photos") : t("Subir las fotos del anuncio", "Upload the listing photos")}
        </button>}
        {!!photos.length && <button type="button" className="btn acc" onClick={send} disabled={!!busy}>{busy === "send" ? t("Mirando las fotos…", "Looking at the photos…") : t(`Revisar ${photos.length === 1 ? "la foto" : `las ${photos.length} fotos`}`, `Check ${photos.length === 1 ? "the photo" : `the ${photos.length} photos`}`)}</button>}
      </div>
      <p className="rp-note">{t("Hasta 8 fotos. Guárdalas del anuncio o hazlas en la visita. No las guardamos: solo lo que se ve en ellas.", "Up to 8 photos. Save them from the listing or take them at the viewing. We don't keep them, only what they show.")}</p>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

"use client";
import { useRef, useState } from "react";
import { useLang, useLRouter, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import type { AssetFeatures, FeatureChange } from "@/lib/agency/features-core";
import { uploadAssetFile, type UploadResult } from "./AssetFiles";
import { useDictation } from "./useDictation";

type Item = { key: string; name: string; state: "subiendo" | "leyendo" | "ok" | "error"; result?: UploadResult; error?: string };

/** Sube los archivos uno detrás de otro (el móvil va justo de red) y enseña cómo va cada uno. */
function useUploads(assetId: string, section: "documentos" | "multimedia", onDone: () => void) {
  const [items, setItems] = useState<Item[]>([]);
  const patch = (key: string, p: Partial<Item>) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
  async function add(files: FileList | null) {
    const list = Array.from(files ?? []);
    if (!list.length) return;
    const fresh = list.map((f, i) => ({ key: `${Date.now()}-${i}-${f.name}`, name: f.name, state: "subiendo" as const }));
    setItems((xs) => [...fresh, ...xs]);
    for (const [i, file] of list.entries()) {
      const key = fresh[i].key;
      try {
        const result = await uploadAssetFile(file, { createUrl: `/api/panel/inmuebles/${assetId}/archivos`, processUrl: (id) => `/api/panel/archivos/${id}`, section, onStage: (s) => patch(key, { state: s }) });
        patch(key, { state: result.status === "rechazado" ? "error" : "ok", result });
      } catch (e) {
        patch(key, { state: "error", error: e instanceof Error ? e.message : "No se ha podido subir." });
      }
    }
    onDone();
  }
  return { items, add, busy: items.some((x) => x.state === "subiendo" || x.state === "leyendo") };
}

function Capture({ label, alt, accept, onFiles, busy, primary }: { label: string; alt: string; accept: string; onFiles: (f: FileList | null) => void; busy: boolean; primary?: boolean }) {
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const take = (e: React.ChangeEvent<HTMLInputElement>) => { onFiles(e.target.files); e.target.value = ""; };
  return (
    <div className="vc-capture">
      <button type="button" className={`btn ${primary ? "acc" : ""}`} onClick={() => cam.current?.click()} disabled={busy}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z" /><circle cx="12" cy="13" r="3.5" /></svg>
        {label}
      </button>
      <button type="button" className="btn ghost" onClick={() => pick.current?.click()} disabled={busy}>{alt}</button>
      <input ref={cam} type="file" accept={accept.split(",")[0]} capture="environment" multiple hidden onChange={take} />
      <input ref={pick} type="file" accept={accept} multiple hidden onChange={take} />
    </div>
  );
}

/**
 * En la visita: fotos con la cámara, características dictadas (la IA las entiende y tú confirmas) y
 * documentos fotografiados, que pasan por la verificación de siempre.
 */
export function VisitComplete({ assetId, photos, current }: { assetId: string; photos: number; current: AssetFeatures & { labels: string[] } }) {
  const t = useT();
  const lang = useLang();
  const router = useLRouter();
  const refresh = () => router.refresh();
  const pics = useUploads(assetId, "multimedia", refresh);
  const docs = useUploads(assetId, "documentos", refresh);

  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [proposal, setProposal] = useState<{ next: AssetFeatures; changes: FeatureChange[]; note: string | null } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const dict = useDictation(lang, (s) => setText((x) => (x ? `${x} ${s}` : s)));

  async function understand() {
    setBusy(true); setError(null); setSaved(null);
    try {
      const r = await fetch(`/api/panel/inmuebles/${assetId}/caracteristicas`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, lang }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "No se ha podido entender el texto.");
      setProposal(j);
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); }
  }
  async function save() {
    if (!proposal) return;
    setBusy(true); setError(null);
    try {
      const r = await fetch(`/api/panel/inmuebles/${assetId}/caracteristicas`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...proposal.next, note: proposal.note }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.");
      setSaved(proposal.changes.length ? t(`${proposal.changes.length} cambios guardados en los datos del anuncio.`, `${proposal.changes.length} changes saved to the listing data.`) : t("Observaciones guardadas en la nota de la visita.", "Notes saved to the viewing note."));
      setProposal(null); setText("");
      refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Error"); } finally { setBusy(false); }
  }

  const photoCount = photos + pics.items.filter((x) => x.state === "subiendo" || x.state === "leyendo").length;
  return (
    <div className="vc">
      <section className="card vp-card" aria-labelledby="vc-1">
        <div className="vp-h"><span className="vc-n" aria-hidden="true">1</span><h2 id="vc-1">{t("Fotos", "Photos")}</h2>{photoCount > 0 && <span className="badge">{photoCount}</span>}</div>
        <p className="muted t-14 vc-p">{t("Haz las fotos seguidas, estancia por estancia. Se suben a la galería y la IA les pone la estancia; la portada la eliges en el expediente.", "Take the photos one after another, room by room. They go to the gallery and the AI labels the room; you pick the cover in the file.")}</p>
        <Capture label={t("Hacer fotos", "Take photos")} alt={t("Elegir de la galería", "Choose from gallery")} accept="image/*,video/*" onFiles={pics.add} busy={false} primary />
        {pics.items.length > 0 && (
          <ul className="vc-list" aria-live="polite">{pics.items.map((x) => (
            <li key={x.key} className={x.state}><span className="vc-st" aria-hidden="true" /><span className="vc-name">{x.result?.room ? tr(x.result.room, lang) : x.name}</span>
              <small>{x.state === "subiendo" ? t("Subiendo…", "Uploading…") : x.state === "leyendo" ? t("Mirando la foto…", "Looking at the photo…") : x.state === "ok" ? t("En la galería", "In the gallery") : (x.error ?? x.result?.reasons?.[0] ?? t("No se ha guardado", "Not saved"))}</small></li>
          ))}</ul>
        )}
      </section>

      <section className="card vp-card" aria-labelledby="vc-2">
        <div className="vp-h"><span className="vc-n" aria-hidden="true">2</span><h2 id="vc-2">{t("Características", "Features")}</h2></div>
        <p className="muted t-14 vc-p">{current.labels.length ? <>{t("Ahora:", "Now:")} {current.labels.join(" · ")}</> : t("Todavía no hay características guardadas.", "No features saved yet.")}</p>
        {!proposal ? (<>
          <div className="qi-input">
            <textarea className="input txt" rows={4} value={dict.interim ? `${text}${text ? " " : ""}${dict.interim}` : text} onChange={(e) => setText(e.target.value)} readOnly={dict.listening}
              aria-label={t("Lo que ves en la visita", "What you see at the viewing")}
              placeholder={t("Ej.: Ático de 3 habitaciones y 2 baños, terraza de 20 m², sin ascensor, exterior, calefacción de gas. Cocina para reformar, mucha luz por la tarde.", "E.g.: 3-bedroom penthouse with 2 bathrooms, 20 m² terrace, no lift, exterior, gas heating. Kitchen needs renovating, lots of afternoon light.")} />
            {dict.supported && (
              <button type="button" className={`qi-mic${dict.listening ? " on" : ""}`} onClick={dict.listening ? dict.stop : dict.start} aria-pressed={dict.listening} aria-label={dict.listening ? t("Parar el dictado", "Stop dictation") : t("Dictar", "Dictate")} title={dict.listening ? t("Parar", "Stop") : t("Dictar", "Dictate")}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></svg>
              </button>
            )}
          </div>
          {dict.listening && <p className="qi-live t-13" role="status"><i aria-hidden="true" />{t("Escuchando… pulsa el micrófono para terminar.", "Listening… tap the microphone to finish.")}</p>}
          {dict.error && <p className="error t-13">{dict.error === "permiso" ? t("Permite el micrófono en el navegador para dictar.", "Allow the microphone in your browser to dictate.") : t("El dictado se ha cortado. Vuelve a pulsar el micrófono.", "Dictation stopped. Tap the microphone again.")}</p>}
          <div className="qi-actions"><button type="button" className="btn" disabled={busy || dict.listening || text.trim().length < 4} onClick={understand}>{busy ? t("Entendiendo…", "Understanding…") : t("Ver los cambios", "See the changes")}</button></div>
        </>) : (
          <div className="vc-review">
            {proposal.changes.length ? (
              <ul className="vc-changes">{proposal.changes.map((c) => <li key={c.field}><b>{c.label}</b><span><s>{c.from ?? "—"}</s> → <ins>{c.to}</ins></span></li>)}</ul>
            ) : <p className="muted t-14" style={{ margin: 0 }}>{t("No cambia ningún dato del anuncio.", "No listing data changes.")}</p>}
            {proposal.note && <div className="vc-note"><span className="eyebrow">{t("Nota de la visita", "Viewing note")}</span><p>{proposal.note}</p></div>}
            <div className="qi-actions">
              <button type="button" className="btn acc" disabled={busy || (!proposal.changes.length && !proposal.note)} onClick={save}>{busy ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
              <button type="button" className="btn ghost" disabled={busy} onClick={() => setProposal(null)}>{t("Corregir el texto", "Edit the text")}</button>
            </div>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        {saved && <p className="ok-msg t-14" role="status">{saved}</p>}
      </section>

      <section className="card vp-card" aria-labelledby="vc-3">
        <div className="vp-h"><span className="vc-n" aria-hidden="true">3</span><h2 id="vc-3">{t("Documentos", "Documents")}</h2></div>
        <p className="muted t-14 vc-p">{t("Fotografía los papeles que te den (IBI, cédula, certificado energético, escritura…). La IA comprueba que son de este inmueble y lee fechas e importes.", "Photograph the papers you're given (property tax, habitability certificate, energy certificate, deeds…). The AI checks they belong to this property and reads dates and amounts.")}</p>
        <Capture label={t("Fotografiar documento", "Photograph document")} alt={t("Subir archivo", "Upload file")} accept="image/*,application/pdf" onFiles={docs.add} busy={false} />
        {docs.items.length > 0 && (
          <ul className="vc-list" aria-live="polite">{docs.items.map((x) => (
            <li key={x.key} className={x.state}><span className="vc-st" aria-hidden="true" /><span className="vc-name">{x.result?.label ? tr(x.result.label, lang) : x.name}</span>
              <small>{x.state === "subiendo" ? t("Subiendo…", "Uploading…") : x.state === "leyendo" ? t("Verificando…", "Checking…") : x.state === "ok" ? (x.result?.needsReview ? t("Leído: confirma los datos en el expediente", "Read: confirm the data in the file") : t("Verificado", "Verified")) : (x.error ?? (x.result?.reasons?.length ? tr(x.result.reasons[0], lang) : t("Rechazado: no es de este inmueble o está incompleto", "Rejected: not for this property or incomplete")))}</small></li>
          ))}</ul>
        )}
      </section>
    </div>
  );
}

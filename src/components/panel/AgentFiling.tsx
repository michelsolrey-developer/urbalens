"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import type { AgentAction } from "@/lib/agency/agent-core";
import { uploadAssetFile } from "./AssetFiles";

type Section = "multimedia" | "documentos";
type Row = { n: number; nombre: string; seccion: Section; on: boolean; state: "listo" | "subiendo" | "leyendo" | "ok" | "error"; note?: string };
type Asset = { id: string; label: string };

const kb = (b: number) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

/** Miniatura local de un adjunto (el archivo aún no está subido). */
function Thumb({ file }: { file: File | undefined }) {
  const url = useMemo(() => (file && file.type.startsWith("image/") ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  if (url) return <img src={url} alt="" className="af-thumb" />; // eslint-disable-line @next/next/no-img-element
  const ext = (file?.name.split(".").pop() ?? "").slice(0, 4).toUpperCase();
  return <span className="af-thumb af-ext" aria-hidden="true">{file?.type.startsWith("video/") ? "▶" : ext || "?"}</span>;
}

/** Buscador de inmuebles de la cartera para cambiar el destino. */
function AssetPicker({ onPick, onCancel }: { onPick: (a: Asset) => void; onCancel: () => void }) {
  const t = useT();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Asset[] | null>(null);
  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setRes(null); return; }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/panel/buscar?q=${encodeURIComponent(term)}`, { signal: ctrl.signal });
        if (!r.ok) return;
        const j = (await r.json()) as { assets: { items: { id: string; title: string | null; address: string | null }[] } };
        setRes(j.assets.items.map((a) => ({ id: a.id, label: a.title || a.address || a.id })));
      } catch { /* cancelada */ }
    }, 180);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [q]);
  return (
    <div className="af-picker">
      <input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Busca el inmueble por dirección, título o referencia…", "Search the property by address, title or reference…")} aria-label={t("Buscar inmueble", "Search property")} />
      {res && (res.length ? <ul>{res.slice(0, 8).map((a) => <li key={a.id}><button type="button" onClick={() => onPick(a)}>{a.label}</button></li>)}</ul> : <p className="muted">{t("Ningún inmueble coincide.", "No property matches.")}</p>)}
      <button type="button" className="as-link" onClick={onCancel}>{t("Cancelar", "Cancel")}</button>
    </div>
  );
}

/**
 * Propuesta «Archivar en el expediente»: inmueble de destino, sección de cada adjunto y cuáles se suben.
 * Al confirmar sube los archivos desde el navegador (como en el expediente) y registra la decisión.
 */
export function FilingCard({ chatId, a, files, onChange }: { chatId: string; a: AgentAction; files: Map<number, File>; onChange: (a: AgentAction, message?: { text: string; at: string } | null) => void }) {
  const t = useT();
  const lang = useLang();
  const input = a.input as { inmueble_id: string; inmueble_etiqueta?: string | null; archivos: { n: number; seccion: Section; nombre?: string | null }[] };
  const [asset, setAsset] = useState<Asset>({ id: input.inmueble_id, label: input.inmueble_etiqueta || t("Inmueble propuesto", "Suggested property") });
  const [picking, setPicking] = useState(false);
  const [rows, setRows] = useState<Row[]>(input.archivos.map((x) => ({ n: x.n, nombre: x.nombre ?? `#${x.n}`, seccion: x.seccion, on: true, state: "listo" })));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(a.result?.text ? tr(a.result.text, lang) : null);
  const done = useRef(false);
  // Lo ya subido no se vuelve a subir si hay que reintentar la confirmación.
  const uploaded = useRef(new Map<number, { file_id: string; nombre: string; seccion: Section; detalle?: string | null; rechazado?: boolean }>());
  const set = (n: number, patch: Partial<Row>) => setRows((xs) => xs.map((r) => (r.n === n ? { ...r, ...patch } : r)));
  const available = rows.filter((r) => files.has(r.n));
  const chosen = rows.filter((r) => r.on && files.has(r.n));

  async function decide(decision: "confirmar" | "descartar", extra: Record<string, unknown> = {}) {
    const res = await fetch(`/api/panel/agente/${chatId}/acciones`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action_id: a.id, decision, ...extra }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error ?? "No se pudo guardar.");
    onChange(j.action, j.message ?? null);
  }

  async function confirm() {
    if (!chosen.length || busy || done.current) return;
    setBusy(true); setErr(null);
    // De dos en dos: suficiente para que vaya rápido sin saturar la subida.
    const queue = chosen.filter((r) => !uploaded.current.has(r.n));
    const worker = async () => {
      for (let r = queue.shift(); r; r = queue.shift()) {
        const file = files.get(r.n)!;
        set(r.n, { state: "subiendo" });
        try {
          const u = await uploadAssetFile(file, { createUrl: `/api/panel/inmuebles/${asset.id}/archivos`, processUrl: (id) => `/api/panel/archivos/${id}`, section: r.seccion, onStage: (st) => set(r!.n, { state: st }) });
          if (u.status === "rechazado") {
            const why = (u.reasons ?? []).join(" ");
            set(r.n, { state: "error", note: `${t("Rechazado y no guardado", "Rejected, not saved")}: ${(u.reasons ?? []).map((x) => tr(x, lang)).join(" ")}` });
            uploaded.current.set(r.n, { file_id: u.fileId, nombre: file.name, seccion: r.seccion, detalle: why.slice(0, 200), rechazado: true });
            continue;
          }
          const note = u.label ? tr(u.label, lang) : u.room ? u.room : null;
          set(r.n, { state: "ok", note: note ?? undefined });
          uploaded.current.set(r.n, { file_id: u.fileId, nombre: file.name, seccion: r.seccion, detalle: note });
        } catch (e) {
          set(r.n, { state: "error", note: e instanceof Error ? tr(e.message, lang) : "Error" });
        }
      }
    };
    await Promise.all([worker(), worker()]);
    const subidos = chosen.map((r) => uploaded.current.get(r.n)).filter((x): x is NonNullable<typeof x> => !!x);
    try {
      if (!subidos.length) throw new Error(t("No se ha podido subir ningún archivo.", "No file could be uploaded."));
      done.current = true;
      await decide("confirmar", { input: { ...input, inmueble_id: asset.id, inmueble_etiqueta: asset.label, archivos: chosen.map((r) => ({ n: r.n, seccion: r.seccion, nombre: r.nombre })), subidos } });
    } catch (e) {
      done.current = false;
      setErr(e instanceof Error ? tr(e.message, lang) : String(e));
    } finally { setBusy(false); }
  }

  const stateText = (r: Row) => r.state === "subiendo" ? t("Subiendo…", "Uploading…") : r.state === "leyendo" ? (r.seccion === "documentos" ? t("Leyendo con IA…", "Reading with AI…") : t("Guardando…", "Saving…")) : r.state === "ok" ? (r.note ? `✓ ${r.note}` : "✓") : r.state === "error" ? r.note : null;

  return (
    <div className="af">
      <div className="af-dest">
        <span className="muted">{t("Destino", "Destination")}</span>
        {picking ? <AssetPicker onPick={(x) => { setAsset(x); setPicking(false); }} onCancel={() => setPicking(false)} />
          : <><b>{asset.label}</b><button type="button" className="as-link" disabled={busy} onClick={() => setPicking(true)}>{t("Cambiar", "Change")}</button></>}
      </div>
      <ul className="af-list">{rows.map((r) => {
        const f = files.get(r.n);
        return (
          <li key={r.n} className={`${!f ? "gone" : ""}${!r.on ? " off" : ""} ${r.state}`}>
            <label className="af-on"><input type="checkbox" checked={r.on && !!f} disabled={!f || busy} onChange={(e) => set(r.n, { on: e.target.checked })} aria-label={t(`Incluir ${r.nombre}`, `Include ${r.nombre}`)} /></label>
            <Thumb file={f} />
            <span className="af-name"><b title={r.nombre}>{r.nombre}</b><small className="muted">{f ? kb(f.size) : t("Ya no está en esta pestaña", "No longer in this tab")}{stateText(r) ? ` · ${stateText(r)}` : ""}</small></span>
            <select className="input" value={r.seccion} disabled={busy || !f} onChange={(e) => set(r.n, { seccion: e.target.value as Section })} aria-label={t(`Sección de ${r.nombre}`, `Section for ${r.nombre}`)}>
              <option value="multimedia">{t("Fotos y multimedia", "Photos and media")}</option>
              <option value="documentos">{t("Documentos", "Documents")}</option>
            </select>
          </li>
        );
      })}</ul>
      {available.length < rows.length && <p className="muted af-warn">{t("Los archivos se quedan en esta pestaña del navegador hasta que confirmas. Si has recargado, vuelve a adjuntar los que faltan.", "Files stay in this browser tab until you confirm. If you reloaded, attach the missing ones again.")}</p>}
      {err && <p className="ag-err" role="alert">{err}</p>}
      <div className="ag-actions">
        <button type="button" className="btn acc" disabled={busy || !chosen.length} onClick={confirm}>{busy ? t("Subiendo…", "Uploading…") : t(`Archivar ${chosen.length} archivo${chosen.length === 1 ? "" : "s"}`, `File ${chosen.length} attachment${chosen.length === 1 ? "" : "s"}`)}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => decide("descartar").catch((e) => setErr(String(e)))}>{t("Descartar", "Discard")}</button>
      </div>
    </div>
  );
}

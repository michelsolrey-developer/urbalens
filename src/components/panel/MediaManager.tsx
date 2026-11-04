"use client";
import { useEffect, useRef, useState } from "react";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { MB, moveItem, ROOMS } from "@/lib/agency/files-core";
import { deleteMediaAction, reorderMediaAction, updateMediaAction } from "@/app/panel/media-actions";

export type MediaFile = { id: string; category: string; name: string; mime: string; size: number; room: string | null; ai_description: string | null; url: string | null; canDelete?: boolean };

const ROOM_EN: Record<string, string> = { salón: "living room", cocina: "kitchen", dormitorio: "bedroom", baño: "bathroom", terraza: "terrace", balcón: "balcony", fachada: "facade", vistas: "views", "zona común": "common area", plano: "floor plan", documento: "document", otra: "other" };
const size = (b: number) => (b >= MB ? `${(b / MB).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/**
 * Galería del inmueble: arrastrar para ordenar (o con las flechas), la primera foto es la portada,
 * corregir la estancia y la descripción de la IA y borrar archivos.
 */
export function MediaManager({ assetId, files }: { assetId: string; files: MediaFile[] }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [items, setItems] = useState(files);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const live = useRef<HTMLParagraphElement>(null);
  useEffect(() => { setItems(files); }, [files]);

  const roomLabel = (r: string | null) => (r ? cap(lang === "en" ? ROOM_EN[r] ?? r : r) : null);
  const coverId = items.find((f) => f.category === "foto")?.id ?? null;
  const say = (msg: string) => { if (live.current) live.current.textContent = msg; };

  async function saveOrder(next: MediaFile[], msg: string) {
    const prev = items;
    setItems(next); setError(null); setSaving(true);
    const r = await reorderMediaAction(assetId, next.map((f) => f.id));
    setSaving(false);
    if (r.error) { setItems(prev); setError(tr(r.error, lang)); return; }
    say(msg);
    router.refresh();
  }
  const move = (id: string, to: number) => {
    const from = items.findIndex((f) => f.id === id);
    if (from < 0 || to < 0 || to >= items.length || from === to) return;
    saveOrder(moveItem(items, from, to), t(`Movido a la posición ${to + 1}.`, `Moved to position ${to + 1}.`));
  };
  const makeCover = (id: string) => saveOrder(moveItem(items, items.findIndex((f) => f.id === id), 0), t("Nueva foto de portada.", "New cover photo."));

  async function remove(id: string) {
    const prev = items;
    setItems((xs) => xs.filter((f) => f.id !== id)); setConfirm(null); setError(null);
    const r = await deleteMediaAction(id);
    if (r.error) { setItems(prev); setError(tr(r.error, lang)); return; }
    say(t("Archivo borrado.", "File deleted."));
    router.refresh();
  }

  async function saveMeta(id: string, room: string | null, description: string) {
    setError(null); setSaving(true);
    const r = await updateMediaAction(id, room, description);
    setSaving(false);
    if (r.error) { setError(tr(r.error, lang)); return; }
    setItems((xs) => xs.map((f) => (f.id === id ? { ...f, room, ai_description: description.trim() || null } : f)));
    setEditing(null);
    router.refresh();
  }

  if (!items.length) return <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t("Aún no hay fotos ni vídeos. El agente de anuncios los usará para describir el inmueble.", "No photos or videos yet. The listings agent will use them to describe the property.")}</p>;

  return (
    <div className="mm">
      {items.length > 1 && <p className="mm-hint muted">{t("Arrastra para ordenar (o usa las flechas). La primera foto es la portada del anuncio.", "Drag to reorder (or use the arrows). The first photo is the listing's cover.")}</p>}
      {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
      <p ref={live} className="sr-only" aria-live="polite" />
      <ul className={`fg-grid mm-grid${saving ? " saving" : ""}`}>
        {items.map((f, i) => {
          const isCover = f.id === coverId;
          const title = roomLabel(f.room) ?? (f.category === "video" ? t("Vídeo", "Video") : f.category === "plano" ? t("Plano", "Floor plan") : f.name);
          return (
            <li key={f.id} className={`fg-item mm-item${dragId === f.id ? " dragging" : ""}${overId === f.id && dragId !== f.id ? " over" : ""}${isCover ? " cover" : ""}${editing === f.id ? " editing" : ""}`}
              draggable={editing !== f.id}
              onDragStart={(e) => { setDragId(f.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", f.id); }}
              onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverId(f.id); } }}
              onDragLeave={() => setOverId((x) => (x === f.id ? null : x))}
              onDrop={(e) => { e.preventDefault(); const id = dragId; setDragId(null); setOverId(null); if (id && id !== f.id) move(id, i); }}
              onDragEnd={() => { setDragId(null); setOverId(null); }}>
              <div className="mm-media">
                {f.mime.startsWith("image/") && f.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <a href={f.url} target="_blank" rel="noreferrer" draggable={false}><img src={f.url} alt={f.ai_description ?? f.name} loading="lazy" draggable={false} /></a>
                ) : f.mime.startsWith("video/") && f.url ? (
                  <video src={f.url} controls preload="none" />
                ) : (
                  <a className="fg-file" href={f.url ?? "#"} target="_blank" rel="noreferrer">{f.category === "plano" ? t("Plano", "Floor plan") : t("Archivo", "File")}<span>{f.mime.split("/")[1]?.toUpperCase()}</span></a>
                )}
                {isCover && <span className="mm-cover">{t("Portada", "Cover")}</span>}
                <span className="mm-pos" aria-hidden="true">{i + 1}</span>
              </div>

              {editing === f.id ? (
                <MetaForm f={f} onCancel={() => setEditing(null)} onSave={(room, d) => saveMeta(f.id, room, d)} busy={saving} />
              ) : (
                <figcaption>
                  <b>{title}</b>
                  {f.ai_description && <span>{f.ai_description}</span>}
                  <span className="muted">{size(f.size)}</span>
                </figcaption>
              )}

              {editing !== f.id && (
                confirm === f.id ? (
                  <div className="mm-bar mm-confirm" role="group" aria-label={t("Confirmar borrado", "Confirm deletion")}>
                    <span>{t("¿Borrar este archivo?", "Delete this file?")}</span>
                    <button type="button" className="mm-danger" onClick={() => remove(f.id)}>{t("Borrar", "Delete")}</button>
                    <button type="button" onClick={() => setConfirm(null)}>{t("No", "No")}</button>
                  </div>
                ) : (
                  <div className="mm-bar">
                    <button type="button" aria-label={t(`Mover ${title} antes`, `Move ${title} earlier`)} title={t("Mover antes", "Move earlier")} disabled={i === 0 || saving} onClick={() => move(f.id, i - 1)}>←</button>
                    <button type="button" aria-label={t(`Mover ${title} después`, `Move ${title} later`)} title={t("Mover después", "Move later")} disabled={i === items.length - 1 || saving} onClick={() => move(f.id, i + 1)}>→</button>
                    {f.category === "foto" && !isCover && <button type="button" disabled={saving} onClick={() => makeCover(f.id)}>{t("Portada", "Cover")}</button>}
                    {f.category === "foto" && <button type="button" onClick={() => setEditing(f.id)}>{t("Editar", "Edit")}</button>}
                    {f.canDelete !== false && <button type="button" className="mm-danger" aria-label={t(`Borrar ${f.name}`, `Delete ${f.name}`)} onClick={() => setConfirm(f.id)}>{t("Borrar", "Delete")}</button>}
                  </div>
                )
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function MetaForm({ f, onSave, onCancel, busy }: { f: MediaFile; onSave: (room: string | null, description: string) => void; onCancel: () => void; busy: boolean }) {
  const t = useT();
  const lang = useLang();
  const [room, setRoom] = useState(f.room ?? "");
  const [desc, setDesc] = useState(f.ai_description ?? "");
  return (
    <form className="mm-form" onSubmit={(e) => { e.preventDefault(); onSave(room || null, desc); }}>
      <label className="field">{t("Estancia", "Room")}
        <select className="input" value={room} onChange={(e) => setRoom(e.target.value)}>
          <option value="">—</option>
          {ROOMS.map((r) => <option key={r} value={r}>{cap(lang === "en" ? ROOM_EN[r] ?? r : r)}</option>)}
        </select>
      </label>
      <label className="field">{t("Descripción", "Description")}
        <textarea className="input txt" rows={3} maxLength={400} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder={t("Lo que se ve en la foto. El agente de anuncios lo usará.", "What the photo shows. The listings agent will use it.")} />
      </label>
      <div className="mm-actions">
        <button className="btn acc" type="submit" disabled={busy}>{busy ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
        <button className="btn ghost" type="button" onClick={onCancel}>{t("Cancelar", "Cancel")}</button>
      </div>
    </form>
  );
}

/** Botón de borrar un archivo de «Documentos» (el documento leído se conserva). */
export function DeleteFileButton({ id, name }: { id: string; name: string }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    const r = await deleteMediaAction(id);
    setBusy(false);
    if (r.error) { setError(tr(r.error, lang)); return; }
    router.refresh();
  }
  if (!sure) return <button type="button" className="btn ghost sm" aria-label={t(`Borrar ${name}`, `Delete ${name}`)} onClick={() => setSure(true)}>{t("Borrar", "Delete")}</button>;
  return (
    <span className="mm-inline">
      <button type="button" className="btn ghost sm mm-danger" disabled={busy} onClick={go}>{busy ? "…" : t("Sí, borrar", "Yes, delete")}</button>
      <button type="button" className="as-link" onClick={() => setSure(false)}>{t("No", "No")}</button>
      {error && <span className="error">{error}</span>}
    </span>
  );
}

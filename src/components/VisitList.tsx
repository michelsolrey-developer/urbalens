"use client";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { track } from "@/lib/funnel";

type Item = { id: string; title: string; sub: string };
type Saved = Record<string, { done?: boolean; note?: string }>;

// Un aviso compartido para que la lista se vuelva a leer al guardar (y si otra pestaña cambia lo guardado).
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => { listeners.delete(fn); window.removeEventListener("storage", fn); };
};
const read = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };

const put = (reportId: string, list: string, state: Saved) =>
  fetch(`/api/reports/${reportId}/listas`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ list, state }), keepalive: true }).catch(() => undefined);

/**
 * Lista marcable para la visita o la firma. Lo marcado y las notas se guardan en este navegador (localStorage, por
 * informe y lista) y, con la cuenta iniciada, también en la cuenta: así siguen ahí en otro móvil u ordenador.
 * Si no hay almacenamiento, la lista funciona igual sin guardar.
 */
export function VisitList({ reportId, list, items, lang = "es", account = false }: { reportId: string; list: string; items: Item[]; lang?: "es" | "en"; account?: boolean }) {
  const en = lang === "en";
  const key = `ul:check:${reportId}:${list}`;
  // Con cuenta: lo guardado en la cuenta manda; si la cuenta aún no tiene nada, se sube lo de este navegador.
  useEffect(() => {
    if (!account) return;
    let gone = false;
    fetch(`/api/reports/${reportId}/listas`).then((r) => (r.ok ? r.json() : null)).then((all: Record<string, Saved> | null) => {
      if (gone || !all) return;
      const remote = all[list];
      if (remote && Object.keys(remote).length) {
        try { localStorage.setItem(key, JSON.stringify(remote)); listeners.forEach((fn) => fn()); } catch { /* sin almacenamiento */ }
      } else {
        const local = read(key);
        if (local) { try { put(reportId, list, JSON.parse(local) as Saved); } catch { /* guardado ilegible */ } }
      }
    }).catch(() => undefined);
    return () => { gone = true; };
  }, [account, reportId, list, key]);
  const raw = useSyncExternalStore(subscribe, () => read(key), () => null);
  // Sin almacenamiento (modo privado bloqueado) lo marcado vive solo en memoria mientras la página está abierta.
  const [mem, setMem] = useState<Saved | null>(null);
  const state = useMemo<Saved>(() => {
    if (mem) return mem;
    try { return raw ? (JSON.parse(raw) as Saved) : {}; } catch { return {}; }
  }, [raw, mem]);
  const [open, setOpen] = useState<string | null>(null);

  const save = (next: Saved) => {
    try { localStorage.setItem(key, JSON.stringify(next)); listeners.forEach((fn) => fn()); }
    catch { setMem(next); }
    if (account) put(reportId, list, next);
  };
  const patch = (id: string, v: { done?: boolean; note?: string }) => save({ ...state, [id]: { ...state[id], ...v } });
  const done = items.filter((i) => state[i.id]?.done).length;
  if (!items.length) return null;

  return (
    <div className="ck">
      <p className="ck-count" aria-live="polite">
        {en ? `${done} of ${items.length} checked` : `${done} de ${items.length} hechas`}
        <span className="ck-hint">{account ? (en ? " · saved to your account" : " · se guarda en tu cuenta") : (en ? " · saved on this device only. Log in to keep it on any device" : " · se guarda solo en este dispositivo. Entra en tu cuenta para tenerlo en cualquiera")}</span>
      </p>
      <ul className="rp-ask ck-list">
        {items.map((c) => {
          const s = state[c.id] ?? {};
          const nid = `ck-${list}-${c.id}`;
          const showNote = open === c.id || !!s.note;
          return (
            <li key={c.id} className={s.done ? "is-done" : undefined}>
              <input id={`${nid}-c`} type="checkbox" className="ck-input" checked={!!s.done} onChange={(e) => { patch(c.id, { done: e.target.checked }); if (e.target.checked) track("lista_marcada"); }} />
              <div>
                <label htmlFor={`${nid}-c`} className="ck-label">
                  <span className="ck-box" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg></span>
                  <b>{c.title}</b>
                </label>
                <small>{c.sub}</small>
                {showNote ? (
                  <textarea
                    className="ck-note" rows={2} defaultValue={s.note ?? ""}
                    aria-label={en ? `Note: ${c.title}` : `Nota: ${c.title}`}
                    placeholder={en ? "What they told you…" : "Qué te han dicho…"}
                    autoFocus={open === c.id && !s.note}
                    onBlur={(e) => { const note = e.target.value.trim(); if (note && note !== (s.note ?? "")) track("nota_visita"); patch(c.id, { note }); setOpen(null); }}
                  />
                ) : (
                  <button type="button" className="ck-add" onClick={() => setOpen(c.id)}>{en ? "+ Add a note" : "+ Añadir nota"}</button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

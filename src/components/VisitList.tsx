"use client";
import { useEffect, useState } from "react";

type Item = { id: string; title: string; sub: string };
type Saved = Record<string, { done?: boolean; note?: string }>;

/**
 * Lista marcable para la visita o la firma. Lo marcado y las notas se guardan solo en este navegador
 * (localStorage, por informe y lista); si no hay almacenamiento, la lista funciona igual sin guardar.
 */
export function VisitList({ reportId, list, items, lang = "es" }: { reportId: string; list: string; items: Item[]; lang?: "es" | "en" }) {
  const en = lang === "en";
  const key = `ul:check:${reportId}:${list}`;
  const [state, setState] = useState<Saved>({});
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) setState(JSON.parse(raw)); } catch { /* sin almacenamiento */ }
  }, [key]);

  const save = (next: Saved) => {
    setState(next);
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* sin almacenamiento */ }
  };
  const patch = (id: string, v: { done?: boolean; note?: string }) => save({ ...state, [id]: { ...state[id], ...v } });
  const done = items.filter((i) => state[i.id]?.done).length;

  return (
    <div className="ck">
      <p className="ck-count" aria-live="polite">
        {en ? `${done} of ${items.length} checked` : `${done} de ${items.length} hechas`}
        <span className="ck-hint">{en ? " · saved on this device only" : " · se guarda solo en este dispositivo"}</span>
      </p>
      <ul className="rp-ask ck-list">
        {items.map((c) => {
          const s = state[c.id] ?? {};
          const nid = `ck-${list}-${c.id}`;
          const showNote = open === c.id || !!s.note;
          return (
            <li key={c.id} className={s.done ? "is-done" : undefined}>
              <input id={`${nid}-c`} type="checkbox" className="ck-input" checked={!!s.done} onChange={(e) => patch(c.id, { done: e.target.checked })} />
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
                    onBlur={(e) => { patch(c.id, { note: e.target.value.trim() }); setOpen(null); }}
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

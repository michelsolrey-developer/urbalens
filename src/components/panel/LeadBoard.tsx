"use client";
import Link from "@/i18n/Link";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { useEffect, useRef, useState } from "react";
import { moveLeadAction } from "@/app/panel/crm-actions";
import { LeadDetails } from "./LeadDetails";

export type BoardLead = {
  id: string; status: string; kindLabel: string; source: string;
  contact: { id: string; name: string } | null; asset: { id: string; label: string } | null;
  meta: string; needs: string | null; lostReason: string | null;
};

type Drag = { id: string; x: number; y: number; dx: number; dy: number; w: number; over: string | null };

/**
 * Tablero de oportunidades: se arrastran las tarjetas entre etapas (ratón, o el asa ⠿ en el móvil).
 * Con el teclado, sobre una tarjeta, ← y → la mueven a la etapa anterior o siguiente.
 * Al soltar en «Perdido» se pide el motivo (opcional).
 */
export function LeadBoard({ stages: raw, initial }: { stages: [string, string][]; initial: BoardLead[] }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const stages: [string, string][] = raw.map(([k, n]) => [k, tr(n, lang)]);
  const [leads, setLeads] = useState(initial);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [lost, setLost] = useState<{ id: string; from: string } | null>(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [landed, setLanded] = useState<string | null>(null);
  const [detail, setDetail] = useState<string | null>(null);
  const start = useRef<{ id: string; x: number; y: number; el: HTMLElement; pointer: number } | null>(null);
  const moved = useRef(false);
  const board = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<string | null>(null);

  useEffect(() => setLeads(initial), [initial]);
  useEffect(() => {
    if (!focusAfter.current) return;
    document.querySelector<HTMLElement>(`[data-lead="${focusAfter.current}"]`)?.focus();
    focusAfter.current = null;
  });

  async function commit(id: string, to: string, why: string | null) {
    const prev = leads.find((l) => l.id === id);
    if (!prev || prev.status === to) return;
    setError(null);
    setLeads((xs) => xs.map((l) => (l.id === id ? { ...l, status: to, lostReason: to === "perdido" ? why : null } : l)));
    setLanded(id); setTimeout(() => setLanded((x) => (x === id ? null : x)), 700);
    const fail = (msg: string) => { setLeads((xs) => xs.map((l) => (l.id === id ? prev : l))); setError(msg); };
    try {
      const r = await moveLeadAction(id, to, why);
      if (r.error) return fail(tr(r.error, lang));
    } catch { return fail(t("No se pudo mover la oportunidad. Comprueba la conexión y vuelve a intentarlo.", "Couldn't move the opportunity. Check your connection and try again.")); }
    router.refresh();
  }
  const requestMove = (id: string, to: string) => {
    const l = leads.find((x) => x.id === id);
    if (!l || l.status === to) return;
    if (to === "perdido") { setReason(""); setLost({ id, from: l.status }); return; }
    commit(id, to, null);
  };

  const colAt = (x: number, y: number) => (document.elementFromPoint(x, y)?.closest("[data-col]") as HTMLElement | null)?.dataset.col ?? null;

  function onDown(e: React.PointerEvent<HTMLElement>, id: string) {
    if (e.button !== 0) return;
    const fromGrip = (e.target as HTMLElement).closest(".crm-grip");
    if (e.pointerType === "touch" && !fromGrip) return; // en el móvil se arrastra desde el asa; el resto desplaza la página
    const el = e.currentTarget;
    start.current = { id, x: e.clientX, y: e.clientY, el, pointer: e.pointerId };
    moved.current = false;
  }
  function onMove(e: React.PointerEvent<HTMLElement>) {
    const s = start.current;
    if (!s || e.pointerId !== s.pointer) return;
    if (!drag) {
      if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < 6) return;
      const r = s.el.getBoundingClientRect();
      s.el.setPointerCapture(e.pointerId);
      moved.current = true;
      setDrag({ id: s.id, x: e.clientX, y: e.clientY, dx: s.x - r.left, dy: s.y - r.top, w: r.width, over: null });
      return;
    }
    e.preventDefault();
    // Desplaza el tablero si la tarjeta se acerca a un borde.
    const b = board.current?.getBoundingClientRect();
    if (b && board.current) { if (e.clientX > b.right - 60) board.current.scrollLeft += 14; else if (e.clientX < b.left + 60) board.current.scrollLeft -= 14; }
    setDrag({ ...drag, x: e.clientX, y: e.clientY, over: colAt(e.clientX, e.clientY) });
  }
  function onUp(e: React.PointerEvent<HTMLElement>) {
    const s = start.current;
    start.current = null;
    if (!s || !drag) return;
    const to = colAt(e.clientX, e.clientY);
    setDrag(null);
    if (to) requestMove(s.id, to);
  }
  function onKey(e: React.KeyboardEvent, l: BoardLead) {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    const i = stages.findIndex(([k]) => k === l.status);
    const j = i + (e.key === "ArrowRight" ? 1 : -1);
    if (j < 0 || j >= stages.length) return;
    e.preventDefault();
    focusAfter.current = l.id;
    requestMove(l.id, stages[j][0]);
  }

  const dragged = drag ? leads.find((l) => l.id === drag.id) : null;
  const stageLabel = (k: string) => stages.find(([s]) => s === k)?.[1] ?? k;

  return (
    <>
      <p className="crm-hint">{t("Pulsa una tarjeta para abrirla y arrástrala para cambiarla de etapa (en el móvil, desde", "Click a card to open it and drag it to change its stage (on mobile, from")} <span aria-hidden="true">⠿</span>{t("; con el teclado, Intro para abrir y ← → para mover).", "; with the keyboard, Enter to open and ← → to move).")}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div ref={board} className={`crm-board${drag ? " dragging" : ""}`}>
        {stages.map(([status, label]) => {
          const col = leads.filter((l) => l.status === status);
          return (
            <section key={status} data-col={status} className={`crm-col${drag?.over === status && dragged?.status !== status ? " over" : ""}`} aria-label={`${label}: ${col.length}`}>
              <header><b>{label}</b><span className="badge">{col.length}</span></header>
              {col.map((l) => (
                <article key={l.id} data-lead={l.id} tabIndex={0} aria-roledescription={t("tarjeta arrastrable", "draggable card")} aria-label={t(`${l.contact?.name ?? "Oportunidad"}, ${label}. Intro para abrirla; flechas izquierda y derecha para cambiar de etapa.`, `${l.contact?.name ?? "Opportunity"}, ${label}. Enter to open it; left and right arrows to change stage.`)}
                  className={`card crm-lead${drag?.id === l.id ? " placeholder" : ""}${landed === l.id ? " landed" : ""}`}
                  onPointerDown={(e) => onDown(e, l.id)} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => { start.current = null; setDrag(null); }}
                  onClickCapture={(e) => { if (moved.current) { e.preventDefault(); e.stopPropagation(); moved.current = false; } }}
                  onClick={(e) => { if (!(e.target as HTMLElement).closest("a, .crm-grip")) setDetail(l.id); }}
                  onKeyDown={(e) => { if (e.key === "Enter" && e.target === e.currentTarget) { e.preventDefault(); setDetail(l.id); } else onKey(e, l); }}>
                  <LeadCard l={l} />
                </article>
              ))}
              {!col.length && <div className="crm-drop">{drag ? t("Suelta aquí", "Drop here") : t("Sin oportunidades", "No opportunities")}</div>}
            </section>
          );
        })}
      </div>

      {drag && dragged && (
        <div className="card crm-lead crm-ghost" style={{ width: drag.w, transform: `translate(${drag.x - drag.dx}px, ${drag.y - drag.dy}px) rotate(2deg)` }} aria-hidden="true"><LeadCard l={dragged} /></div>
      )}

      {detail && (
        <div className="crm-modal" role="dialog" aria-modal="true" aria-label={t("Oportunidad", "Opportunity")} onClick={(e) => { if (e.target === e.currentTarget) setDetail(null); }} onKeyDown={(e) => e.key === "Escape" && setDetail(null)}>
          <div className="card crm-modal-box ld-modal">
            <div className="ld-modal-h"><h2>{t("Oportunidad", "Opportunity")}</h2><button type="button" className="as-link" onClick={() => setDetail(null)} autoFocus>{t("Cerrar", "Close")}</button></div>
            <LeadDetails id={detail} onStatus={(s) => setLeads((xs) => xs.map((x) => (x.id === detail ? { ...x, status: s } : x)))} />
          </div>
        </div>
      )}

      {lost && (
        <div className="crm-modal" role="dialog" aria-modal="true" aria-labelledby="lost-h" onKeyDown={(e) => e.key === "Escape" && setLost(null)}>
          <form className="card crm-modal-box" onSubmit={(e) => { e.preventDefault(); const x = lost; setLost(null); commit(x.id, "perdido", reason.trim() || null); }}>
            <h2 id="lost-h">{t("Marcar como perdida", "Mark as lost")}</h2>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t(`Pasa de «${stageLabel(lost.from)}» a «Perdido». El motivo ayuda a ver en Analítica por qué se pierden oportunidades.`, `Moves from «${stageLabel(lost.from)}» to «Lost». The reason helps Analytics show why opportunities are lost.`)}</p>
            <label className="field">{t("Motivo (opcional)", "Reason (optional)")}<input className="input" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t("Precio, zona, ha comprado con otra agencia…", "Price, area, bought through another agency…")} maxLength={200} /></label>
            <div className="auto-actions"><button className="btn acc" type="submit">{t("Marcar como perdida", "Mark as lost")}</button><button className="btn ghost" type="button" onClick={() => setLost(null)}>{t("Cancelar", "Cancel")}</button></div>
          </form>
        </div>
      )}
    </>
  );
}

function LeadCard({ l }: { l: BoardLead }) {
  const t = useT();
  return (
    <>
      <div className="crm-lead-top"><span className="eyebrow">{l.kindLabel} · {l.source}</span><span className="crm-grip" aria-hidden="true" title={t("Arrastrar", "Drag")}>⠿</span></div>
      {l.contact ? <Link href={`/panel/contactos/${l.contact.id}`} draggable={false}><b>{l.contact.name}</b></Link> : <b>{t("Sin contacto", "No contact")}</b>}
      {l.asset && <Link href={`/panel/inmuebles/${l.asset.id}`} className="muted" style={{ fontSize: 13 }} draggable={false}>{l.asset.label}</Link>}
      {l.meta && <div className="muted" style={{ fontSize: 12.5 }}>{l.meta}</div>}
      {l.needs && <p style={{ margin: 0, fontSize: 13 }}>{l.needs.slice(0, 140)}{l.needs.length > 140 ? "…" : ""}</p>}
      {l.lostReason && <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{t("Motivo", "Reason")}: {l.lostReason}</p>}
    </>
  );
}

"use client";
import Link from "@/i18n/Link";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { locale, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { useEffect, useState } from "react";
import { getLeadAction, leadNoteAction, moveLeadAction, updateLeadAction, type LeadDetail } from "@/app/panel/crm-actions";
import { eur } from "@/lib/format";

const STAGES: [string, string][] = [["nuevo", "Nuevo"], ["contactado", "Contactado"], ["visita", "Visita"], ["oferta", "Oferta"], ["ganado", "Ganado"]];
const KIND_ALL: [string, string, string][] = [["comprador", "Comprar", "Buy"], ["inquilino", "Alquilar", "Rent"], ["propietario", "Captación", "Acquisition"]];
const kinds = (lang: Lang): [string, string][] => KIND_ALL.map(([k, es, en]) => [k, lang === "en" ? en : es]);
const ACT_ALL: Record<string, [string, string]> = { nota: ["Nota", "Note"], llamada: ["Llamada", "Call"], email: ["Correo", "Email"], whatsapp: ["WhatsApp", "WhatsApp"], visita: ["Visita", "Viewing"], tarea: ["Tarea", "Task"], sistema: ["Sistema", "System"] };
const act = (k: string, lang: Lang) => (ACT_ALL[k] ? ACT_ALL[k][lang === "en" ? 1 : 0] : k);
const fmt = (iso: string, lang: Lang) => new Date(iso).toLocaleString(locale(lang), { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
const daysSince = (iso: string | null) => (iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)) : null);

/**
 * Ficha de una oportunidad sin salir de la página: etapa (con historial), datos editables, notas.
 * Se usa desplegada en la ficha del contacto y en un diálogo desde el tablero.
 */
export function LeadDetails({ id, onStatus, hideContact }: { id: string; onStatus?: (status: string) => void; hideContact?: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const KIND = kinds(lang);
  const KIND_LABEL = Object.fromEntries(KIND);
  const [l, setL] = useState<LeadDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [form, setForm] = useState({ kind: "comprador", budget: "", zone: "", needs: "" });
  const [lost, setLost] = useState<string | null>(null);
  const [note, setNote] = useState({ kind: "nota", body: "" });
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);

  async function load() {
    const d = await getLeadAction(id);
    if (!d) { setMissing(true); return; }
    setL(d);
    setForm({ kind: d.kind, budget: d.budget ? String(d.budget) : "", zone: d.zone ?? "", needs: d.needs ?? "" });
  }
  useEffect(() => { load(); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function move(status: string, reason: string | null = null) {
    if (!l || l.status === status) return;
    setBusy("stage"); setMsg(null);
    const prev = l.status;
    setL({ ...l, status, stage_changed_at: new Date().toISOString() });
    const r = await moveLeadAction(l.id, status, reason);
    setBusy(null);
    if (r.error) { setL((x) => x && { ...x, status: prev }); setMsg({ text: tr(r.error, lang) }); return; }
    setLost(null); onStatus?.(status); router.refresh(); load();
  }
  async function save() {
    if (!l) return;
    setBusy("save"); setMsg(null);
    const n = Number(form.budget.replace(/\./g, "").replace(",", "."));
    const r = await updateLeadAction(l.id, { kind: form.kind as "comprador", budget: form.budget.trim() && Number.isFinite(n) ? n : null, zone: form.zone, needs: form.needs });
    setBusy(null);
    setMsg(r.error ? { text: tr(r.error, lang) } : { ok: true, text: t("Cambios guardados.", "Changes saved.") });
    if (!r.error) { router.refresh(); load(); }
  }
  async function addNote() {
    if (!l || note.body.trim().length < 2) return;
    setBusy("note"); setMsg(null);
    const r = await leadNoteAction(l.id, note.kind, note.body);
    setBusy(null);
    if (r.error) { setMsg({ text: tr(r.error, lang) }); return; }
    setNote({ kind: note.kind, body: "" }); router.refresh(); load();
  }

  if (missing) return <p className="muted" style={{ margin: 0 }}>{t("Esta oportunidad ya no existe.", "This opportunity no longer exists.")}</p>;
  if (!l) return <div className="ld-load" aria-busy="true"><span /><span /><span /></div>;
  const dirty = form.kind !== l.kind || form.budget !== (l.budget ? String(l.budget) : "") || form.zone !== (l.zone ?? "") || form.needs !== (l.needs ?? "");
  const d = daysSince(l.stage_changed_at);
  const cur = STAGES.findIndex(([k]) => k === l.status);

  return (
    <div className="ld">
      <div className="ld-meta">
        {!hideContact && l.contact && <Link href={`/panel/contactos/${l.contact.id}`}><b>{l.contact.name}</b></Link>}
        {!hideContact && l.contact?.phone && <a href={`tel:${l.contact.phone}`}>{l.contact.phone}</a>}
        {!hideContact && l.contact?.email && <a href={`mailto:${l.contact.email}`}>{l.contact.email}</a>}
        {l.asset && <Link href={`/panel/inmuebles/${l.asset.id}`}>{l.asset.label}</Link>}
        <span className="muted">{KIND_LABEL[l.kind]} · {l.source} · {t("creada el", "created on")} {new Date(l.created_at).toLocaleDateString(locale(lang))}{d !== null ? ` · ${d === 0 ? t("hoy", "today") : t(`${d} día${d === 1 ? "" : "s"}`, `${d} day${d === 1 ? "" : "s"}`)} ${t("en esta etapa", "in this stage")}` : ""}</span>
      </div>

      <div className="ld-stages" role="group" aria-label={t("Etapa", "Stage")}>
        {STAGES.map(([k, n], i) => (
          <button key={k} type="button" disabled={!!busy} className={`${l.status === k ? "on" : ""}${l.status !== "perdido" && i < cur ? " past" : ""}`} aria-pressed={l.status === k} onClick={() => move(k)}>{tr(n, lang)}</button>
        ))}
        <button type="button" disabled={!!busy} className={`lost${l.status === "perdido" ? " on" : ""}`} aria-pressed={l.status === "perdido"} onClick={() => (l.status === "perdido" ? null : setLost(""))}>{t("Perdido", "Lost")}</button>
      </div>
      {l.status === "perdido" && l.lost_reason && <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Motivo", "Reason")}: {l.lost_reason}</p>}
      {lost !== null && (
        <form className="ld-lost" onSubmit={(e) => { e.preventDefault(); move("perdido", lost.trim() || null); }}>
          <input className="input" autoFocus value={lost} onChange={(e) => setLost(e.target.value)} placeholder={t("Motivo (opcional): precio, zona, compró con otra agencia…", "Reason (optional): price, area, bought through another agency…")} maxLength={200} aria-label={t("Motivo de pérdida", "Loss reason")} />
          <button className="btn acc" type="submit" disabled={!!busy}>{t("Marcar como perdida", "Mark as lost")}</button>
          <button className="btn ghost" type="button" onClick={() => setLost(null)}>{t("Cancelar", "Cancel")}</button>
        </form>
      )}

      <div className="ld-form">
        <label className="field">{t("Tipo", "Type")}<select className="input" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KIND.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
        <label className="field">{t("Presupuesto (€)", "Budget (€)")}<input className="input" inputMode="numeric" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })} placeholder={l.budget ? eur(l.budget, lang) : "—"} /></label>
        <label className="field">{t("Zona", "Area")}<input className="input" value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} /></label>
        <label className="field wide">{t("Qué busca", "What they want")}<textarea className="input txt" rows={2} value={form.needs} onChange={(e) => setForm({ ...form, needs: e.target.value })} /></label>
        {dirty && <div className="wide ld-save"><button className="btn acc" type="button" disabled={!!busy} onClick={save}>{busy === "save" ? t("Guardando…", "Saving…") : t("Guardar cambios", "Save changes")}</button><button className="as-link" type="button" onClick={() => setForm({ kind: l.kind, budget: l.budget ? String(l.budget) : "", zone: l.zone ?? "", needs: l.needs ?? "" })}>{t("Deshacer", "Undo")}</button></div>}
      </div>

      <div className="ld-notes">
        <div className="ld-note-new">
          <select className="input" value={note.kind} onChange={(e) => setNote({ ...note, kind: e.target.value })} aria-label={t("Tipo de nota", "Note type")}>{["nota", "llamada", "email", "whatsapp"].map((k) => <option key={k} value={k}>{act(k, lang)}</option>)}</select>
          <input className="input" value={note.body} onChange={(e) => setNote({ ...note, body: e.target.value })} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addNote(); } }} placeholder={t("Añadir una nota a esta oportunidad…", "Add a note to this opportunity…")} aria-label={t("Nota", "Note")} />
          <button className="btn ghost" type="button" disabled={!!busy || note.body.trim().length < 2} onClick={addNote}>{busy === "note" ? "…" : t("Añadir", "Add")}</button>
        </div>
        {l.activity.length ? (
          <ul>{l.activity.slice(0, 8).map((a) => <li key={a.id} className={a.kind === "sistema" ? "sys" : undefined}><span className="ld-k">{act(a.kind, lang)}</span><span className="ld-b">{a.kind === "sistema" ? tr(a.body, lang) : a.body}</span><time>{fmt(a.at, lang)}</time></li>)}</ul>
        ) : <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Sin notas todavía.", "No notes yet.")}</p>}
      </div>
      {msg && <p className={msg.ok ? "ok-msg" : "error"} role={msg.ok ? "status" : "alert"} style={{ margin: 0 }}>{msg.text}</p>}
    </div>
  );
}

/** Lista de oportunidades de un contacto: cada caja se despliega con su ficha. */
export function LeadAccordion({ leads }: { leads: { id: string; kind: string; status: string; summary: string; asset: string | null }[] }) {
  const lang = useLang();
  const KIND_LABEL = Object.fromEntries(kinds(lang));
  const [open, setOpen] = useState<string | null>(null);
  const [status, setStatus] = useState<Record<string, string>>({});
  const label = (k: string) => tr([...STAGES, ["perdido", "Perdido"]].find(([s]) => s === k)?.[1] ?? k, lang);
  return (
    <ul className="ld-list">
      {leads.map((l) => {
        const on = open === l.id, st = status[l.id] ?? l.status;
        return (
          <li key={l.id} className={on ? "open" : undefined}>
            <button type="button" className="ld-sum" aria-expanded={on} onClick={() => setOpen(on ? null : l.id)}>
              <span className="ld-sum-t"><b>{KIND_LABEL[l.kind] ?? l.kind}{l.asset ? <span className="muted"> · {l.asset}</span> : null}</b>{l.summary && <span>{l.summary}</span>}</span>
              <span className={`chip${st === "ganado" ? " ok" : st === "perdido" ? " no" : ""}`}>{label(st)}</span>
              <svg className="ld-chev" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
            {on && <div className="ld-body"><LeadDetails id={l.id} hideContact onStatus={(s) => setStatus((x) => ({ ...x, [l.id]: s }))} /></div>}
          </li>
        );
      })}
    </ul>
  );
}

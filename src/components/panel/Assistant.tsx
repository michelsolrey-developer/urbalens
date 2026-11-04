"use client";
import Link from "@/i18n/Link";
import { useEffect, useRef, useState } from "react";
import { useLang, useLocalize, useT } from "@/i18n/client";
import { tr, trUnit, trUse } from "@/i18n/dict";
import type { Candidate, ChatMessage } from "@/lib/agency/assistant-core";
import type { ReportSummary } from "@/lib/report/types";
import "./assistant.css";

export type ChatView = {
  id: string;
  query: string;
  parcel_ref: string | null;
  address: string | null;
  candidates: Candidate[];
  suggested_ref: string | null;
  ref_catastral: string | null;
  verified_at: string | null;
  report_id: string | null;
  asset_id: string | null;
  messages: ChatMessage[];
};

const EXAMPLES = ["Carrer de Verdi 34, 3º 1ª", "Passeig de Sant Joan 120", "Carrer de Mallorca 401, 2º 2ª"];
const WORKING = ["Catastro", "Certificados energéticos (ICAEN)", "Registre de Turisme", "Planeamiento (AMB)", "Riesgos (ICGC)", "Ruido y aire", "Obras y boletines", "Mercado de alquiler"];
const WORKING_EN = ["Cadastre", "Energy certificates (ICAEN)", "Tourist register", "Planning (AMB)", "Hazards (ICGC)", "Noise and air", "Works and gazettes", "Rental market"];

/** «0427610DF3802G0001XY» → «0427610 DF3802G 0001 XY», más fácil de comparar con la nota simple. */
export const fmtRc = (rc: string) => rc.length === 20 ? `${rc.slice(0, 7)} ${rc.slice(7, 14)} ${rc.slice(14, 18)} ${rc.slice(18)}` : rc;

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Algo ha fallado. Vuelve a intentarlo.");
  return data as T;
}

/* ----------------------------- Texto con formato mínimo ----------------------------- */

function Inline({ text }: { text: string }) {
  // Negrita, enlaces del panel en formato [texto](/panel/…) y direcciones web.
  const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]{1,120}\]\((?:\/panel\/[^\s)]*|https?:\/\/[^\s)]+)\)|https?:\/\/[^\s)]+)/g);
  return <>{parts.map((p, i) => {
    if (p.startsWith("**") && p.endsWith("**")) return <b key={i}>{p.slice(2, -2)}</b>;
    const md = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(p);
    if (md) return md[2].startsWith("/panel/") ? <Link key={i} href={md[2]}>{md[1]}</Link> : <a key={i} href={md[2]} target="_blank" rel="noreferrer">{md[1]}</a>;
    if (/^https?:\/\//.test(p)) return <a key={i} href={p} target="_blank" rel="noreferrer">{p.replace(/^https?:\/\/(www\d?\.)?/, "").slice(0, 42)}{p.length > 50 ? "…" : ""}</a>;
    return <span key={i}>{p}</span>;
  })}</>;
}

export function RichText({ text }: { text: string }) {
  const blocks = text.split(/\n{2,}/).map((b) => b.trim()).filter(Boolean);
  return (
    <>
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*([-•*]|\d+\.)\s+/.test(l))) {
          return <ul key={i}>{lines.map((l, k) => <li key={k}><Inline text={l.replace(/^\s*([-•*]|\d+\.)\s+/, "")} /></li>)}</ul>;
        }
        return <p key={i}>{lines.map((l, k) => <span key={k}>{k > 0 && <br />}<Inline text={l.replace(/^#+\s*/, "")} /></span>)}</p>;
      })}
    </>
  );
}

/* ----------------------------- Piezas ----------------------------- */

const Shield = () => <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6Z" /><path d="m9 12 2.2 2.2L15.5 10" /></svg>;
export const Send = () => <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>;

export function Bubble({ who, children, wide }: { who: "user" | "bot"; children: React.ReactNode; wide?: boolean }) {
  return <div className={`as-msg ${who}${wide ? " wide" : ""}`}><div className="as-bubble">{children}</div></div>;
}

export function Typing() {
  const t = useT();
  return <span className="as-typing" aria-label={t("Escribiendo", "Typing")}><i /><i /><i /></span>;
}

function Working() {
  const t = useT();
  const steps = useLang() === "en" ? WORKING_EN : WORKING;
  const [n, setN] = useState(1);
  useEffect(() => { const t = setInterval(() => setN((x) => Math.min(WORKING.length, x + 1)), 2600); return () => clearInterval(t); }, []);
  return (
    <Bubble who="bot">
      <p>{t("Vivienda confirmada. Estoy cruzando las fuentes oficiales; tarda menos de un minuto.", "Home confirmed. I'm cross-checking the official sources; it takes under a minute.")}</p>
      <ul className="as-steps">{steps.slice(0, n).map((s, i) => <li key={s} className={i === n - 1 ? "now" : ""}>{i === n - 1 ? <Typing /> : "✓"} {s}</li>)}</ul>
    </Bubble>
  );
}

function VerifyCard({ chat, busy, onConfirm, onReset }: { chat: ChatView; busy: boolean; onConfirm: (ref: string, kind: "compra" | "alquiler") => void; onReset: () => void }) {
  const t = useT();
  const lang = useLang();
  const [ref, setRef] = useState<string | null>(chat.suggested_ref);
  const [ok, setOk] = useState(false);
  const [kind, setKind] = useState<"compra" | "alquiler">("compra");
  const [filter, setFilter] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // La vivienda que coincide con planta y puerta puede quedar abajo en la lista: la mostramos.
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(".as-unit.on");
    if (box.current && el) box.current.scrollTop = el.offsetTop - box.current.offsetTop - 8;
  }, []);
  const list = chat.candidates.filter((c) => !filter || `${c.label} ${c.ref}`.toLowerCase().includes(filter.toLowerCase()));
  const sede = chat.parcel_ref ? `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCListaBienes.aspx?rc1=${chat.parcel_ref.slice(0, 7)}&rc2=${chat.parcel_ref.slice(7, 14)}` : null;
  const many = chat.candidates.length > 1;
  return (
    <div className="as-verify">
      {many && (
        <>
          <div className="as-verify-head">
            <b>{t(`${chat.candidates.length} inmuebles en la finca`, `${chat.candidates.length} units in the building`)}</b>
            {chat.candidates.length > 6 && <input className="input" placeholder={t("Filtrar: planta 3, puerta 1…", "Filter: floor 3, door 1…")} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("Filtrar inmuebles", "Filter units")} />}
          </div>
          <div ref={box} className="as-units" role="radiogroup" aria-label={t("Elige la vivienda", "Choose the home")}>
            {list.map((c) => (
              <label key={c.ref} className={`as-unit${ref === c.ref ? " on" : ""}`}>
                <input type="radio" name="unit" checked={ref === c.ref} onChange={() => { setRef(c.ref); setOk(false); }} />
                <span><b>{trUnit(c.label, lang)}</b><small>{[trUse(c.use, lang), c.builtM2 ? `${c.builtM2} m²` : null, c.yearBuilt].filter(Boolean).join(" · ")}</small></span>
                {c.ref === chat.suggested_ref && <em>{t("coincide", "match")}</em>}
              </label>
            ))}
            {!list.length && <p className="muted" style={{ margin: 8 }}>{t("Ningún inmueble coincide con el filtro.", "No unit matches the filter.")}</p>}
          </div>
        </>
      )}
      {ref ? (
        <div className="as-rc">
          <span className="eyebrow">{t("Referencia catastral", "Cadastral reference")}</span>
          <code>{fmtRc(ref)}</code>
          <label className="as-check">
            <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
            <span>{t("He comprobado que esta referencia coincide con la de la vivienda (nota simple, recibo del IBI o ficha del Catastro).", "I have checked that this reference matches the home's (registry extract, property tax bill or Cadastre record).")}</span>
          </label>
          <div className="as-kind" role="radiogroup" aria-label={t("Operación", "Transaction")}>
            {(["compra", "alquiler"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "compra" ? t("Venta", "Sale") : t("Alquiler", "Rental")}</button>)}
          </div>
          <div className="as-actions">
            <button className="btn acc" type="button" disabled={!ok || busy} onClick={() => onConfirm(ref, kind)}>{busy ? t("Generando…", "Generating…") : t("Confirmar vivienda", "Confirm home")}</button>
            {sede && <a className="btn ghost" href={sede} target="_blank" rel="noreferrer">{t("Ver en la Sede del Catastro", "View on the Cadastre website")}</a>}
            <button className="as-link" type="button" onClick={onReset}>{t("No es esta finca", "Not this building")}</button>
          </div>
        </div>
      ) : (
        <p className="muted as-hint">{t("Elige la vivienda para ver su referencia catastral.", "Choose the home to see its cadastral reference.")}</p>
      )}
    </div>
  );
}

/* ----------------------------- Conversación ----------------------------- */

export function Assistant({ initial, initialSummary, starters }: { initial: ChatView | null; initialSummary: ReportSummary | null; starters: string[] }) {
  const t = useT();
  const lang = useLang();
  const L = useLocalize();
  const [chat, setChat] = useState<ChatView | null>(initial);
  const [summary, setSummary] = useState<ReportSummary | null>(initialSummary);
  const [pendingQuery, setPendingQuery] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);
  const [asking, setAsking] = useState<{ q: string; a: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const [added, setAdded] = useState<string | null>(initial?.asset_id ?? null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const verified = !!chat?.verified_at;
  const busy = !!pendingQuery || verifying || !!asking;

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [chat, pendingQuery, verifying, asking, error]);

  function reset() {
    setChat(null); setSummary(null); setError(null); setAdded(null); setInput("");
    window.history.replaceState(null, "", L("/panel/asistente?modo=vivienda"));
    field.current?.focus();
  }

  async function start(q: string) {
    setError(null); setPendingQuery(q); setInput("");
    try {
      const { chat: c } = await post<{ chat: ChatView }>("/api/panel/asistente", { query: q });
      setChat(c);
      window.history.replaceState(null, "", L(`/panel/asistente?c=${c.id}`));
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : String(e));
      setInput(q);
    } finally {
      setPendingQuery(null);
    }
  }

  async function confirm(ref: string, kind: "compra" | "alquiler") {
    if (!chat) return;
    setError(null); setVerifying(true);
    try {
      const r = await post<{ chat: ChatView; summary: ReportSummary | null }>(`/api/panel/asistente/${chat.id}/verificar`, { ref, kind, confirmed: true });
      setChat(r.chat); setSummary(r.summary);
      setTimeout(() => field.current?.focus(), 50);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : String(e));
    } finally {
      setVerifying(false);
    }
  }

  async function ask(q: string) {
    if (!chat) return;
    setError(null); setInput(""); setAsking({ q, a: "" });
    try {
      const res = await fetch(`/api/panel/asistente/${chat.id}/mensajes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: q }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? t("No he podido responder.", "I couldn't answer."));
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let a = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        a += dec.decode(value, { stream: true });
        setAsking({ q, a });
      }
      const at = new Date().toISOString();
      setChat((c) => c && { ...c, messages: [...c.messages, { role: "user", text: q, at }, { role: "assistant", text: a.trim(), at }] });
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : String(e));
      setInput(q);
    } finally {
      setAsking(null);
    }
  }

  async function addToPortfolio() {
    if (!chat) return;
    try {
      const { assetId } = await post<{ assetId: string }>(`/api/panel/asistente/${chat.id}/cartera`);
      setAdded(assetId);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : String(e));
    }
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const q = input.trim();
    if (!q || busy) return;
    if (!chat) start(q);
    else if (verified) ask(q);
  }

  const placeholder = !chat ? t("Escribe la dirección de la vivienda o su referencia catastral…", "Type the home's address or its cadastral reference…") : verified ? t("Pregunta lo que quieras sobre esta vivienda…", "Ask anything about this home…") : t("Confirma primero la vivienda", "Confirm the home first");

  return (
    <div className="as-stage">
      <div className="as-scroll" aria-live="polite">
        <div className="as-thread">
          <Bubble who="bot">
            <p>{t("Hola. Escribe la dirección de la vivienda (calle, número, planta y puerta) o su referencia catastral.", "Hi. Type the home's address (street, number, floor and door) or its cadastral reference.")}</p>
            <p>{t("Antes de darte ningún dato te pediré que confirmes la referencia catastral, para asegurarnos de que es la vivienda que buscas.", "Before giving you any data I'll ask you to confirm the cadastral reference, to make sure it's the home you're looking for.")}</p>
          </Bubble>
          {!chat && !pendingQuery && (
            <div className="as-chips">{EXAMPLES.map((x) => <button key={x} type="button" onClick={() => start(x)}>{x}</button>)}</div>
          )}

          {(chat || pendingQuery) && <Bubble who="user"><p>{chat?.query ?? pendingQuery}</p></Bubble>}
          {pendingQuery && <Bubble who="bot"><p>{t("Buscando la finca en el Catastro…", "Looking up the building in the Cadastre…")} <Typing /></p></Bubble>}

          {chat && (
            <Bubble who="bot" wide={!verified}>
              <p>{t("He encontrado la finca en el Catastro:", "I found the building in the Cadastre:")} <b>{chat.address ?? chat.query}</b>{chat.parcel_ref ? <> · {t("parcela", "plot")} <span className="as-mono">{chat.parcel_ref}</span></> : null}.</p>
              {!verified && <p>{chat.candidates.length > 1 ? t("Elige la vivienda y comprueba que la referencia catastral es la correcta.", "Choose the home and check the cadastral reference is correct.") : t("Comprueba que la referencia catastral es la correcta.", "Check the cadastral reference is correct.")}</p>}
              {!verified && <VerifyCard chat={chat} busy={verifying} onConfirm={confirm} onReset={reset} />}
            </Bubble>
          )}

          {verifying && <Working />}

          {chat && verified && (
            <>
              <div className="as-msg bot"><div className="as-status"><Shield /><span>{t("Vivienda verificada", "Home verified")} · <span className="as-mono">{fmtRc(chat.ref_catastral ?? "")}</span></span></div></div>
              <Bubble who="bot">
                {summary ? (
                  <>
                    <p>{t("Expediente listo con fuentes oficiales.", "File ready with official sources.")}</p>
                    <div className="as-sum"><span className="r"><b>{summary.red}</b>{t("rojas", "red")}</span><span className="a"><b>{summary.amber}</b>{t("ámbar", "amber")}</span><span className="g"><b>{summary.green}</b>{t("verdes", "green")}</span></div>
                  </>
                ) : <p>{t("Expediente listo con fuentes oficiales.", "File ready with official sources.")}</p>}
                <p>{t("Pregúntame lo que necesites: edificio, certificado energético, pisos turísticos, urbanismo, riesgos, entorno, mercado o un texto para el anuncio.", "Ask me whatever you need: building, energy certificate, tourist flats, planning, hazards, surroundings, market or a text for the listing.")}</p>
                <div className="as-inline-actions">
                  {chat.report_id && <Link href={`/informe/${chat.report_id}`} target="_blank">{t("Ver el informe completo →", "See the full report →")}</Link>}
                  {added ? <Link href={`/panel/inmuebles/${added}`}>{t("Abrir el expediente →", "Open the file →")}</Link> : <button type="button" className="as-link" onClick={addToPortfolio}>{t("Añadir a la cartera", "Add to portfolio")}</button>}
                </div>
              </Bubble>
              {!chat.messages.length && !asking && (
                <div className="as-chips">{starters.map((x) => <button key={x} type="button" onClick={() => ask(x)}>{x}</button>)}</div>
              )}
            </>
          )}

          {chat?.messages.map((msg, i) => <Bubble key={i} who={msg.role === "user" ? "user" : "bot"}>{msg.role === "user" ? <p>{msg.text}</p> : <RichText text={msg.text} />}</Bubble>)}
          {asking && (
            <>
              <Bubble who="user"><p>{asking.q}</p></Bubble>
              <Bubble who="bot">{asking.a ? <RichText text={asking.a} /> : <p><Typing /></p>}</Bubble>
            </>
          )}
          {error && <div className="as-msg bot"><div className="as-error" role="alert">{error}</div></div>}
          <div ref={end} />
        </div>
      </div>

      <form className="as-composer" onSubmit={submit}>
        <textarea
          ref={field}
          rows={1}
          value={input}
          placeholder={placeholder}
          aria-label={placeholder}
          disabled={!!chat && !verified}
          maxLength={2000}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
        />
        {chat && <button type="button" className="as-new" onClick={reset} disabled={busy}>{t("Nueva consulta", "New lookup")}</button>}
        <button type="submit" className="as-send" aria-label={t("Enviar", "Send")} disabled={busy || !input.trim() || (!!chat && !verified)}><Send /></button>
      </form>
      <p className="as-disc">{t("Información de fuentes públicas con su origen. No es asesoramiento jurídico ni una tasación.", "Information from public sources, with their origin. Not legal advice or a valuation.")}</p>
    </div>
  );
}

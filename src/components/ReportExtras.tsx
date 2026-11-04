"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Bubble, RichText, Typing } from "@/components/panel/Assistant";
import type { ChatMessage } from "@/lib/agency/assistant-core";
import "@/components/panel/assistant.css";

/** Descargar en PDF (impresión del navegador con estilos de impresión) y copiar el enlace para compartir. */
export function ReportTools() {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try { await navigator.clipboard.writeText(location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* sin permiso: el usuario puede copiar la URL */ }
  }
  return (
    <div className="rep-tools no-print">
      <button type="button" className="btn ghost" onClick={() => window.print()}>Descargar PDF</button>
      <button type="button" className="btn ghost" onClick={copy}>{copied ? "Enlace copiado" : "Copiar enlace para compartir"}</button>
    </div>
  );
}

/** Desbloqueo del informe completo con la cuenta de prueba. */
export function UnlockButton({ reportId, left }: { reportId: string; left: number }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function unlock() {
    setBusy(true); setError(null);
    const res = await fetch(`/api/reports/${reportId}/unlock`, { method: "POST" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ?? "No se ha podido desbloquear."); setBusy(false); return; }
    router.refresh();
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <button type="button" className="btn acc" disabled={busy} onClick={unlock}>{busy ? "Desbloqueando…" : "Ver el informe completo"}</button>
      <span className="muted" style={{ fontSize: 13 }}>Usará 1 de tus {left} informes gratis de la cuenta de prueba.</span>
      {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}

/** Asistente de IA del particular sobre su informe. */
export function ReportAssistant({ reportId, initial, left, starters }: { reportId: string; initial: ChatMessage[]; left: number; starters: string[] }) {
  const [messages, setMessages] = useState<ChatMessage[]>(initial);
  const [remaining, setRemaining] = useState(left);
  const [asking, setAsking] = useState<{ q: string; a: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [input, setInput] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (box.current) box.current.scrollTop = box.current.scrollHeight; }, [messages, asking, error]);

  async function ask(q: string) {
    if (!q.trim() || asking || remaining <= 0) return;
    setError(null); setInput(""); setAsking({ q, a: "" });
    try {
      const res = await fetch(`/api/reports/${reportId}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ message: q }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? "No he podido responder.");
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
      setMessages((m) => [...m, { role: "user", text: q, at }, { role: "assistant", text: a.trim(), at }]);
      setRemaining((n) => n - 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setInput(q);
    } finally {
      setAsking(null);
    }
  }

  return (
    <section className="panel no-print" id="asistente">
      <div className="panel-head"><span className="n">IA</span><h2>Pregunta sobre este piso</h2></div>
      <p className="lead">El asistente responde solo con los datos de este informe y te dice de qué fuente sale cada uno.</p>
      <div className="as-stage rep-as">
        <div className="as-scroll" ref={box} aria-live="polite">
          <div className="as-thread">
            <Bubble who="bot"><p>Pregúntame lo que quieras sobre el edificio, el entorno, los riesgos, el mercado o qué mirar en la visita.</p></Bubble>
            {!messages.length && !asking && <div className="as-chips">{starters.map((x) => <button key={x} type="button" onClick={() => ask(x)}>{x}</button>)}</div>}
            {messages.map((m, i) => <Bubble key={i} who={m.role === "user" ? "user" : "bot"}>{m.role === "user" ? <p>{m.text}</p> : <RichText text={m.text} />}</Bubble>)}
            {asking && <><Bubble who="user"><p>{asking.q}</p></Bubble><Bubble who="bot">{asking.a ? <RichText text={asking.a} /> : <p><Typing /></p>}</Bubble></>}
            {error && <div className="as-msg bot"><div className="as-error" role="alert">{error}</div></div>}
            {remaining <= 0 && !asking && <div className="as-msg bot"><div className="as-error" role="status">Has llegado al máximo de preguntas para este informe. <Link href="/particulares#informe">Crea otro informe</Link> para seguir preguntando.</div></div>}
          </div>
        </div>
        <form className="as-composer" onSubmit={(e) => { e.preventDefault(); ask(input.trim()); }}>
          <textarea rows={1} value={input} maxLength={2000} placeholder="Pregunta lo que quieras sobre este piso…" aria-label="Pregunta sobre este piso"
            disabled={remaining <= 0} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input.trim()); } }} />
          <button type="submit" className="as-send" aria-label="Enviar" disabled={!!asking || !input.trim() || remaining <= 0}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
          </button>
        </form>
        <p className="as-disc">Información de fuentes públicas con su origen. No es asesoramiento jurídico ni una tasación.</p>
      </div>
    </section>
  );
}

"use client";
import { track } from "@/lib/funnel";
import Link from "@/i18n/Link";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { useEffect, useRef, useState } from "react";
import { Bubble, RichText, Typing } from "@/components/panel/Assistant";
import type { ChatMessage } from "@/lib/agency/assistant-core";
import "@/components/panel/assistant.css";
import { tr } from "@/i18n/dict";

/** Descargar en PDF (impresión del navegador con estilos de impresión) y copiar el enlace para compartir. */
export function ReportTools() {
  const t = useT();
  const [copied, setCopied] = useState(false);
  async function share() {
    track("compartir");
    const url = location.href;
    // En el móvil, el menú de compartir del sistema (WhatsApp, correo…); si no hay o se cancela, se copia el enlace.
    if (typeof navigator.share === "function" && matchMedia("(pointer: coarse)").matches) {
      try { await navigator.share({ title: document.title, url }); return; } catch (e) { if ((e as Error).name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* sin permiso: el usuario puede copiar la URL */ }
  }
  return (
    <div className="rep-tools no-print">
      <div className="rep-tools-btns">
        <button type="button" className="btn ghost sm" onClick={share} aria-live="polite">{copied ? t("Enlace copiado", "Link copied") : t("Compartir", "Share")}</button>
        <button type="button" className="btn ghost sm" onClick={() => { track("pdf"); document.querySelectorAll("details").forEach((d) => { d.open = true; }); window.print(); }}>{t("Imprimir o guardar PDF", "Print or save as PDF")}</button>
      </div>
      <p className="rep-tools-note">{t(
        "Quien abra el enlace verá este informe completo, sin necesidad de cuenta. Tus casillas y notas de la visita no se comparten: se quedan en este dispositivo.",
        "Anyone with the link sees this full report, no account needed. Your viewing ticks and notes aren't shared: they stay on this device.",
      )}</p>
    </div>
  );
}

/** Desbloqueo del informe completo con la cuenta de prueba. */
export function UnlockButton({ reportId, left }: { reportId: string; left: number }) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function unlock() {
    setBusy(true); setError(null);
    const res = await fetch(`/api/reports/${reportId}/unlock`, { method: "POST" });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { setError(json.error ? tr(json.error, lang) : t("No se ha podido desbloquear.", "Couldn't unlock it.")); setBusy(false); return; }
    track("desbloqueo");
    router.refresh();
  }
  return (
    <div className="stack" style={{ gap: 8 }}>
      <button type="button" className="btn acc" disabled={busy} onClick={unlock}>{busy ? t("Desbloqueando…", "Unlocking…") : t("Ver el informe completo", "See the full report")}</button>
      <span className="muted t-13">{t(`Usará 1 de tus ${left} informes gratis de la cuenta de prueba.`, `This will use 1 of your ${left} free trial reports.`)}</span>
      {error && <p className="error" role="alert" style={{ margin: 0 }}>{error}</p>}
    </div>
  );
}

/** Asistente de IA del particular sobre su informe. */
export function ReportAssistant({ reportId, initial, left, starters }: { reportId: string; initial: ChatMessage[]; left: number; starters: string[] }) {
  const t = useT();
  const lang = useLang();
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
      setMessages((m) => [...m, { role: "user", text: q, at }, { role: "assistant", text: a.trim(), at }]);
      setRemaining((n) => n - 1);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : String(e));
      setInput(q);
    } finally {
      setAsking(null);
    }
  }

  return (
    <section className="panel no-print" id="asistente">
      <div className="panel-head"><span className="n">IA</span><h2>{t("Pregunta sobre este piso", "Ask about this flat")}</h2></div>
      <p className="lead">{t("El asistente responde solo con los datos de este informe y te dice de qué fuente sale cada uno.", "The assistant only answers with the data in this report and tells you which source each figure comes from.")}</p>
      <div className="as-stage rep-as">
        <div className="as-scroll" ref={box} aria-live="polite">
          <div className="as-thread">
            <Bubble who="bot"><p>{t("Pregúntame lo que quieras sobre el edificio, el entorno, los riesgos, el mercado o qué mirar en la visita.", "Ask me anything about the building, the surroundings, the risks, the market or what to look at during the viewing.")}</p></Bubble>
            {!messages.length && !asking && <div className="as-chips">{starters.map((x) => <button key={x} type="button" onClick={() => ask(x)}>{x}</button>)}</div>}
            {messages.map((m, i) => <Bubble key={i} who={m.role === "user" ? "user" : "bot"}>{m.role === "user" ? <p>{m.text}</p> : <RichText text={m.text} />}</Bubble>)}
            {asking && <><Bubble who="user"><p>{asking.q}</p></Bubble><Bubble who="bot">{asking.a ? <RichText text={asking.a} /> : <p><Typing /></p>}</Bubble></>}
            {error && <div className="as-msg bot"><div className="as-error" role="alert">{error}</div></div>}
            {remaining <= 0 && !asking && <div className="as-msg bot"><div className="as-error" role="status">{t("Has llegado al máximo de preguntas para este informe.", "You've reached the question limit for this report.")} <Link href="/#informe">{t("Crea otro informe", "Create another report")}</Link> {t("para seguir preguntando.", "to keep asking.")}</div></div>}
          </div>
        </div>
        <form className="as-composer" onSubmit={(e) => { e.preventDefault(); ask(input.trim()); }}>
          <textarea rows={1} value={input} maxLength={2000} placeholder={t("Pregunta lo que quieras sobre este piso…", "Ask anything about this flat…")} aria-label={t("Pregunta sobre este piso", "Question about this flat")}
            disabled={remaining <= 0} onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input.trim()); } }} />
          <button type="submit" className="as-send" aria-label={t("Enviar", "Send")} disabled={!!asking || !input.trim() || remaining <= 0}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" /></svg>
          </button>
        </form>
        <p className="as-disc">{t("Información de fuentes públicas con su origen. No es asesoramiento jurídico ni una tasación.", "Information from public sources, with their origin. Not legal advice or a valuation.")}</p>
      </div>
    </section>
  );
}

"use client";
import { useState } from "react";
import Link from "@/i18n/Link";
import type { Actas } from "@/lib/ai/actas";
import { eur } from "@/lib/format";
import { useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";

export function ActasReader({ reportId, signedIn }: { reportId: string; signedIn: boolean }) {
  const t = useT();
  const lang = useLang();
  const e = (n: number) => eur(n, lang);
  const [text, setText] = useState("");
  const [coef, setCoef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ actas: Actas; share: number } | null>(null);

  if (!signedIn) {
    return <div className="card" style={{ padding: 18 }}><p style={{ margin: 0 }}>{t("Para leer las actas con IA,", "To read meeting minutes with AI,")} <Link href={`/login?next=/informe/${reportId}`}>{t("entra con tu email", "log in with your email")}</Link>.</p></div>;
  }

  async function analyze() {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/actas`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, coefPct: coef || 0 }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : t("Error inesperado.", "Unexpected error."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="split" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
      <div className="card ctrl">
        <label className="field" htmlFor="actas">{t("Texto de las actas", "Text of the minutes")}<textarea id="actas" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Pega aquí el texto de una o varias actas…", "Paste the text of one or more sets of minutes here…")} /></label>
        <label className="field" htmlFor="coef">{t("Coeficiente del piso (%)", "Flat's share coefficient (%)")}<input id="coef" className="input" inputMode="decimal" value={coef} onChange={(e) => setCoef(e.target.value)} placeholder="7,8" style={{ maxWidth: 160 }} /></label>
        <button className="btn acc" type="button" onClick={analyze} disabled={busy || text.trim().length < 80}>{busy ? t("Leyendo las actas…", "Reading the minutes…") : t("Analizar actas", "Analyse minutes")}</button>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="disc">{t("Extraemos lo que dicen los documentos. No es asesoramiento jurídico.", "We extract what the documents say. This is not legal advice.")}</div>
      </div>
      <div className="card" style={{ padding: 18 }} aria-live="polite">
        <div className="eyebrow">{t("Resultado", "Result")}</div>
        {!result ? <p className="muted">{t("Pega las actas y pulsa «Analizar actas».", "Paste the minutes and press «Analyse minutes».")}</p> : (
          <div style={{ display: "grid", gap: 12, marginTop: 10 }}>
            {result.actas.resumen && <p style={{ margin: 0 }}>{result.actas.resumen}</p>}
            {result.share > 0 && <div className="card" style={{ padding: 14, background: "var(--accent-soft)", borderColor: "transparent" }}><div className="eyebrow">{t("Derramas que te tocarían", "Your share of levies")}</div><div className="big num">≈ {e(result.share)}</div></div>}
            {result.actas.obras.map((o, i) => <div key={`o${i}`} className="fitem"><b>{o.descripcion}</b><span>{o.estado}{o.importe_total ? ` · ${e(o.importe_total)}` : ""}</span></div>)}
            {result.actas.deudas.map((d, i) => <div key={`d${i}`} className="fitem"><b>{d.detalle}</b><span>{d.importe ? e(d.importe) : ""}{d.accion ? ` · ${d.accion}` : ""}</span></div>)}
            {result.actas.conflictos.map((c, i) => <div key={`c${i}`} className="fitem"><b>{c.tema}</b><span className="muted">{c.detalle}</span></div>)}
            {result.actas.preguntas_vendedor.length > 0 && <div><div className="eyebrow">{t("Pregunta al vendedor", "Ask the seller")}</div><ul>{result.actas.preguntas_vendedor.map((q) => <li key={q}>{q}</li>)}</ul></div>}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";
import { useState } from "react";
import Link from "next/link";
import type { Actas } from "@/lib/ai/actas";
import { eur } from "@/lib/format";

export function ActasReader({ reportId, signedIn }: { reportId: string; signedIn: boolean }) {
  const [text, setText] = useState("");
  const [coef, setCoef] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ actas: Actas; share: number } | null>(null);

  if (!signedIn) {
    return <div className="card" style={{ padding: 18 }}><p style={{ margin: 0 }}>Para leer las actas con IA, <Link href={`/login?next=/informe/${reportId}`}>entra con tu email</Link>.</p></div>;
  }

  async function analyze() {
    setBusy(true); setError(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/actas`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, coefPct: coef || 0 }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setResult(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Error inesperado.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="split" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
      <div className="card ctrl">
        <label className="field" htmlFor="actas">Texto de las actas<textarea id="actas" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Pega aquí el texto de una o varias actas…" /></label>
        <label className="field" htmlFor="coef">Coeficiente del piso (%)<input id="coef" className="input" inputMode="decimal" value={coef} onChange={(e) => setCoef(e.target.value)} placeholder="7,8" style={{ maxWidth: 160 }} /></label>
        <button className="btn acc" type="button" onClick={analyze} disabled={busy || text.trim().length < 80}>{busy ? "Leyendo las actas…" : "Analizar actas"}</button>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="disc">Extraemos lo que dicen los documentos. No es asesoramiento jurídico.</div>
      </div>
      <div className="card" style={{ padding: 18 }} aria-live="polite">
        <div className="eyebrow">Resultado</div>
        {!result ? <p className="muted">Pega las actas y pulsa «Analizar actas».</p> : (
          <div style={{ display: "grid", gap: 12, marginTop: 10 }}>
            {result.actas.resumen && <p style={{ margin: 0 }}>{result.actas.resumen}</p>}
            {result.share > 0 && <div className="card" style={{ padding: 14, background: "var(--accent-soft)", borderColor: "transparent" }}><div className="eyebrow">Derramas que te tocarían</div><div className="big num">≈ {eur(result.share)}</div></div>}
            {result.actas.obras.map((o, i) => <div key={`o${i}`} className="fitem"><b>{o.descripcion}</b><span>{o.estado}{o.importe_total ? ` · ${eur(o.importe_total)}` : ""}</span></div>)}
            {result.actas.deudas.map((d, i) => <div key={`d${i}`} className="fitem"><b>{d.detalle}</b><span>{d.importe ? eur(d.importe) : ""}{d.accion ? ` · ${d.accion}` : ""}</span></div>)}
            {result.actas.conflictos.map((c, i) => <div key={`c${i}`} className="fitem"><b>{c.tema}</b><span className="muted">{c.detalle}</span></div>)}
            {result.actas.preguntas_vendedor.length > 0 && <div><div className="eyebrow">Pregunta al vendedor</div><ul>{result.actas.preguntas_vendedor.map((q) => <li key={q}>{q}</li>)}</ul></div>}
          </div>
        )}
      </div>
    </div>
  );
}

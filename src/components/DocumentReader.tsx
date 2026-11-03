"use client";
import { useState } from "react";
import Link from "next/link";

const KINDS: [string, string][] = [
  ["ite", "Informe o certificado de la ITE"],
  ["nota_simple", "Nota simple del Registro"],
  ["ibi", "Recibo del IBI"],
  ["deudas", "Certificado de deudas con la comunidad"],
  ["cedula", "Cédula de habitabilidad"],
  ["cee", "Certificado de eficiencia energética"],
];

type Result = {
  doc: { resumen: string; campos: { etiqueta: string; valor: string }[]; alertas: { nivel: string; texto: string }[]; preguntas_vendedor: string[] };
  checks: { level: "red" | "amber" | "green"; text: string }[];
};

export function DocumentReader({ reportId, signedIn }: { reportId: string; signedIn: boolean }) {
  const [kind, setKind] = useState(KINDS[0][0]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  if (!signedIn) {
    return <div className="card" style={{ padding: 18 }}><p style={{ margin: 0 }}>Para leer documentos con IA, <Link href={`/login?next=/informe/${reportId}`}>entra con tu email</Link>.</p></div>;
  }

  async function analyze() {
    setBusy(true); setError(null); setResult(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/documents`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, text }) });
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
    <div className="split" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", marginTop: 14 }}>
      <div className="card ctrl">
        <label className="field" htmlFor="doc-kind">Documento
          <select id="doc-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
        </label>
        <label className="field" htmlFor="doc-text">Texto del documento<textarea id="doc-text" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Pega aquí el texto del documento…" /></label>
        <button className="btn acc" type="button" onClick={analyze} disabled={busy || text.trim().length < 60}>{busy ? "Leyendo el documento…" : "Analizar documento"}</button>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="disc">Extraemos datos y los cruzamos con Catastro. No es asesoramiento jurídico. No guardamos nombres ni DNI.</div>
      </div>
      <div className="card" style={{ padding: 18 }} aria-live="polite">
        <div className="eyebrow">Resultado</div>
        {!result ? <p className="muted">Elige el tipo, pega el texto y pulsa «Analizar documento».</p> : (
          <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
            {result.doc.resumen && <p style={{ margin: 0 }}>{result.doc.resumen}</p>}
            {result.checks.map((c, i) => <div key={`c${i}`} className="fitem"><span><span className={`dot ${c.level}`} /> {c.text}</span></div>)}
            {result.doc.campos.map((f, i) => <div key={`f${i}`} className="fitem"><span className="muted">{f.etiqueta}</span><b>{f.valor}</b></div>)}
            {result.doc.alertas.map((a, i) => <div key={`a${i}`} className="fitem"><b>{a.nivel === "alta" ? "Importante" : a.nivel === "media" ? "A revisar" : "Nota"}</b><span>{a.texto}</span></div>)}
            {result.doc.preguntas_vendedor.length > 0 && <div><div className="eyebrow">Pregunta al vendedor</div><ul>{result.doc.preguntas_vendedor.map((q) => <li key={q}>{q}</li>)}</ul></div>}
          </div>
        )}
      </div>
    </div>
  );
}

"use client";
import { useState } from "react";
import Link from "@/i18n/Link";
import { useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";

const KINDS: [string, string, string][] = [
  ["ite", "Informe o certificado de la ITE", "Building inspection (ITE) report or certificate"],
  ["nota_simple", "Nota simple del Registro", "Land registry extract"],
  ["ibi", "Recibo del IBI", "Property tax (IBI) bill"],
  ["deudas", "Certificado de deudas con la comunidad", "Service charge arrears certificate"],
  ["cedula", "Cédula de habitabilidad", "Habitability certificate"],
  ["cee", "Certificado de eficiencia energética", "Energy performance certificate"],
];

type Result = {
  doc: { resumen: string; campos: { etiqueta: string; valor: string }[]; alertas: { nivel: string; texto: string }[]; preguntas_vendedor: string[] };
  checks: { level: "red" | "amber" | "green"; text: string }[];
};

export function DocumentReader({ reportId, signedIn }: { reportId: string; signedIn: boolean }) {
  const t = useT();
  const lang = useLang();
  const [kind, setKind] = useState(KINDS[0][0]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);

  if (!signedIn) {
    return <div className="card" style={{ padding: 18 }}><p style={{ margin: 0 }}>{t("Para leer documentos con IA,", "To read documents with AI,")} <Link href={`/login?next=/informe/${reportId}`}>{t("entra con tu email", "log in with your email")}</Link>.</p></div>;
  }

  async function analyze() {
    setBusy(true); setError(null); setResult(null);
    try {
      const res = await fetch(`/api/reports/${reportId}/documents`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind, text }) });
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
    <div className="split" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", marginTop: 14 }}>
      <div className="card ctrl">
        <label className="field" htmlFor="doc-kind">{t("Documento", "Document")}
          <select id="doc-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>{KINDS.map(([k, l, le]) => <option key={k} value={k}>{t(l, le)}</option>)}</select>
        </label>
        <label className="field" htmlFor="doc-text">{t("Texto del documento", "Document text")}<textarea id="doc-text" className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Pega aquí el texto del documento…", "Paste the document text here…")} /></label>
        <button className="btn acc" type="button" onClick={analyze} disabled={busy || text.trim().length < 60}>{busy ? t("Leyendo el documento…", "Reading the document…") : t("Analizar documento", "Analyse document")}</button>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="disc">{t("Extraemos datos y los cruzamos con Catastro. No es asesoramiento jurídico. No guardamos nombres ni DNI.", "We extract data and check it against the Cadastre. This is not legal advice. We do not store names or ID numbers.")}</div>
      </div>
      <div className="card" style={{ padding: 18 }} aria-live="polite">
        <div className="eyebrow">{t("Resultado", "Result")}</div>
        {!result ? <p className="muted">{t("Elige el tipo, pega el texto y pulsa «Analizar documento».", "Choose the type, paste the text and press «Analyse document».")}</p> : (
          <div style={{ display: "grid", gap: 10, marginTop: 10 }}>
            {result.doc.resumen && <p style={{ margin: 0 }}>{result.doc.resumen}</p>}
            {result.checks.map((c, i) => <div key={`c${i}`} className="fitem"><span><span className={`dot ${c.level}`} /> {c.text}</span></div>)}
            {result.doc.campos.map((f, i) => <div key={`f${i}`} className="fitem"><span className="muted">{f.etiqueta}</span><b>{f.valor}</b></div>)}
            {result.doc.alertas.map((a, i) => <div key={`a${i}`} className="fitem"><b>{a.nivel === "alta" ? t("Importante", "Important") : a.nivel === "media" ? t("A revisar", "To review") : t("Nota", "Note")}</b><span>{a.texto}</span></div>)}
            {result.doc.preguntas_vendedor.length > 0 && <div><div className="eyebrow">{t("Pregunta al vendedor", "Ask the seller")}</div><ul>{result.doc.preguntas_vendedor.map((q) => <li key={q}>{q}</li>)}</ul></div>}
          </div>
        )}
      </div>
    </div>
  );
}

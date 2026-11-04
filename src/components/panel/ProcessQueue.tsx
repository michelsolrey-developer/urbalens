"use client";
import { useEffect, useRef, useState } from "react";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";

/** Llama al servidor en bucle hasta que no queden informes pendientes y refresca la página. */
export function ProcessQueue({ pending, auto = true }: { pending: number; auto?: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const [left, setLeft] = useState(pending);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  async function run() {
    if (running) return;
    setRunning(true); setError(null);
    try {
      for (let i = 0; i < 200; i++) {
        const res = await fetch("/api/panel/process", { method: "POST" });
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Error");
        setLeft(json.remaining);
        router.refresh();
        if (!json.remaining) break;
      }
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : "Error");
    } finally {
      setRunning(false);
    }
  }

  useEffect(() => {
    if (auto && pending > 0 && !started.current) { started.current = true; void run(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!left && !running) return null;
  return (
    <div className="card" style={{ padding: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }} aria-live="polite">
      <span className="dot amber" />
      <span>{running ? t(`Generando informes… quedan ${left}.`, `Generating reports… ${left} left.`) : t(`${left} informe(s) pendiente(s).`, `${left} report(s) pending.`)} {t("Cada uno consulta unas 20 fuentes públicas.", "Each one checks about 20 public sources.")}</span>
      {!running && <button type="button" className="btn acc" onClick={run}>{t("Generar ahora", "Generate now")}</button>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

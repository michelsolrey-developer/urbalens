"use client";
import { useEffect, useRef, useState } from "react";
import { useLRouter as useRouter } from "@/i18n/client";

/** Llama al servidor en bucle hasta que no queden informes pendientes y refresca la página. */
export function ProcessQueue({ pending, auto = true }: { pending: number; auto?: boolean }) {
  const router = useRouter();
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
      setError(e instanceof Error ? e.message : "Error");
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
      <span>{running ? `Generando informes… quedan ${left}.` : `${left} informe(s) pendiente(s).`} Cada uno consulta unas 20 fuentes públicas.</span>
      {!running && <button type="button" className="btn acc" onClick={run}>Generar ahora</button>}
      {error && <span className="error">{error}</span>}
    </div>
  );
}

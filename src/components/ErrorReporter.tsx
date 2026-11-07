"use client";
import { useEffect } from "react";

const sent = new Set<string>();
let count = 0;

/** Envía un error del navegador al backoffice (como mucho 5 por página y sin repetir). */
export function reportClientError(err: unknown, extra: { source?: string | null; digest?: string | null } = {}) {
  try {
    const e = err instanceof Error ? err : new Error(typeof err === "string" ? err : JSON.stringify(err));
    const key = `${e.message}|${location.pathname}`;
    if (sent.has(key) || count >= 5) return;
    sent.add(key); count++;
    const body = JSON.stringify({ message: `${e.name && e.name !== "Error" ? `${e.name}: ` : ""}${e.message}`.slice(0, 1000), stack: e.stack?.slice(0, 8000) ?? null, path: location.pathname, source: extra.source ?? null, digest: extra.digest ?? null });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/errores", blob)) void fetch("/api/errores", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  } catch { /* no se puede hacer nada */ }
}

/** Escucha los errores no controlados del navegador que vienen de nuestro código. */
export function ErrorReporter() {
  useEffect(() => {
    const onError = (ev: ErrorEvent) => {
      // Solo los de nuestros scripts (no extensiones ni scripts de terceros).
      if (ev.filename && !ev.filename.startsWith(location.origin)) return;
      reportClientError(ev.error ?? ev.message, { source: ev.filename || null });
    };
    const onRejection = (ev: PromiseRejectionEvent) => reportClientError(ev.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => { window.removeEventListener("error", onError); window.removeEventListener("unhandledrejection", onRejection); };
  }, []);
  return null;
}

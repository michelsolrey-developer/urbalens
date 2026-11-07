"use client";
import { useEffect } from "react";
import { useT } from "@/i18n/client";
import { reportClientError } from "./ErrorReporter";

/**
 * Pantalla cuando una página falla: lo dice claro, permite reintentar y da un código para soporte.
 * Los fallos del servidor ya quedan registrados allí (traen «digest»); los del navegador se envían aquí.
 */
export function ErrorScreen({ error, reset, home }: { error: Error & { digest?: string }; reset: () => void; home: string }) {
  const t = useT();
  useEffect(() => { if (!error.digest) reportClientError(error); }, [error]);
  return (
    <div className="empty card" role="alert" style={{ margin: "24px 0" }}>
      <span className="empty-ic" aria-hidden="true" style={{ background: "var(--no-soft)", color: "var(--no)" }}>!</span>
      <h2>{t("Algo ha fallado al cargar esta página", "Something went wrong loading this page")}</h2>
      <p>{t("Ya nos ha llegado el aviso. Prueba otra vez; si sigue fallando, escríbenos con el código de abajo.", "We've already been notified. Try again; if it keeps failing, write to us with the code below.")}</p>
      <div className="empty-actions">
        <button type="button" className="btn acc" onClick={reset}>{t("Reintentar", "Try again")}</button>
        <a className="btn ghost" href={home}>{t("Volver al inicio", "Back to start")}</a>
      </div>
      {error.digest && <p className="t-12" style={{ fontFamily: "var(--f-mono)" }}>{t("Código", "Code")}: {error.digest}</p>}
    </div>
  );
}

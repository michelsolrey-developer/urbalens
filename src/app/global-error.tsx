"use client";
import { useEffect } from "react";
import { reportClientError } from "@/components/ErrorReporter";

/** Último recurso: falla el armazón de la web. Sin estilos de la app ni idioma (puede que no hayan cargado). */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => { if (!error.digest) reportClientError(error); }, [error]);
  return (
    <html lang="es">
      <body style={{ margin: 0, minHeight: "100dvh", display: "grid", placeItems: "center", fontFamily: "system-ui, sans-serif", background: "#FBFBF9", color: "#111413", padding: 16 }}>
        <div style={{ maxWidth: 480, textAlign: "center" }}>
          <h1 style={{ fontSize: 24 }}>Algo ha fallado · Something went wrong</h1>
          <p style={{ color: "#5E6461" }}>Ya nos ha llegado el aviso. Prueba otra vez en un momento.</p>
          <button type="button" onClick={reset} style={{ font: "inherit", padding: "10px 18px", borderRadius: 10, border: 0, background: "#0F5B57", color: "#fff", cursor: "pointer" }}>Reintentar · Try again</button>
          {error.digest && <p style={{ fontSize: 12, fontFamily: "ui-monospace, monospace", color: "#5E6461" }}>{error.digest}</p>}
        </div>
      </body>
    </html>
  );
}

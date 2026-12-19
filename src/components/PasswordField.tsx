"use client";
import { useState } from "react";
import { useT } from "@/i18n/client";

/** Campo de contraseña con «Mostrar» (botón de 44 px, accesible con teclado y lector de pantalla). */
export function PasswordField({ id, label, value, onChange, autoComplete, hint, aside, required = true }: {
  id: string; label: string; value: string; onChange: (v: string) => void; autoComplete: "current-password" | "new-password"; hint?: string; aside?: React.ReactNode; required?: boolean;
}) {
  const t = useT();
  const [show, setShow] = useState(false);
  return (
    <div className="field">
      {aside ? <div className="pw-label"><label htmlFor={id}>{label}</label>{aside}</div> : <label htmlFor={id}>{label}</label>}
      <div className="pw-wrap">
        <input id={id} className="input" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required={required} aria-describedby={hint ? `${id}-hint` : undefined} spellCheck={false} autoCapitalize="none" />
        <button type="button" className="pw-toggle" aria-pressed={show} aria-controls={id} onClick={() => setShow((s) => !s)}>{show ? t("Ocultar", "Hide") : t("Mostrar", "Show")}</button>
      </div>
      {hint && <span id={`${id}-hint`} className="pw-hint">{hint}</span>}
    </div>
  );
}

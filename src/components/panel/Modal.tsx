"use client";

import { useEffect, useId, useRef } from "react";
import { useT } from "@/i18n/client";

/**
 * Modal del panel sobre `<dialog>` nativo: el navegador se encarga de poner el resto de la página inerte, de mantener el
 * foco dentro, de cerrarlo con Esc y de devolver el foco al botón que lo abrió. En móvil se abre desde abajo.
 * Se cierra también al pulsar fuera. El contenido se monta solo mientras está abierto.
 */
export function Modal({ open, onClose, title, description, children, footer, size }: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "md" | "lg";
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  const t = useT();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      className={`md${size === "lg" ? " lg" : ""}`}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      {open && (
        <div className="md-in">
          <div className="md-head">
            <div>
              <h2 id={titleId}>{title}</h2>
              {description && <p id={descId}>{description}</p>}
            </div>
            <button type="button" className="md-x" aria-label={t("Cerrar", "Close")} onClick={onClose}>
              <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M6 6l12 12M18 6 6 18" /></svg>
            </button>
          </div>
          <div className="md-body">{children}</div>
          {footer && <div className="md-foot">{footer}</div>}
        </div>
      )}
    </dialog>
  );
}

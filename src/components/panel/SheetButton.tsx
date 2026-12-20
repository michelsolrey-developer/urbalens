"use client";

import { useState } from "react";
import { Modal } from "@/components/panel/Modal";

/** Botón que abre su contenido en un modal (en móvil, una hoja desde abajo). El contenido puede venir del servidor. */
export function SheetButton({ label, title, className, children }: { label: string; title: string; className?: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className={className ?? "btn ghost"} onClick={() => setOpen(true)} aria-haspopup="dialog">{label}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={title}>{children}</Modal>
    </>
  );
}

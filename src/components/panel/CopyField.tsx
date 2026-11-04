"use client";
import { useRef, useState } from "react";
import { useT } from "@/i18n/client";

export function CopyField({ value, label }: { value: string; label?: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  const ref = useRef<HTMLElement>(null);
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      const r = document.createRange();
      if (ref.current) { r.selectNodeContents(ref.current); const s = getSelection(); s?.removeAllRanges(); s?.addRange(r); }
    }
  }
  return (
    <div className="copy">
      <code ref={ref}>{value}</code>
      <button type="button" className="btn ghost" onClick={copy}>{done ? t("Copiado", "Copied") : label ?? t("Copiar", "Copy")}</button>
    </div>
  );
}

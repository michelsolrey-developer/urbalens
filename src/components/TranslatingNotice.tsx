"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Aviso mientras la IA traduce el informe al inglés. La página se vuelve a pedir al servidor cada pocos segundos
 * (sin recargar ni perder el scroll) hasta que la traducción está lista y el aviso desaparece.
 */
export function TranslatingNotice() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => { if (++n > 30) clearInterval(id); else if (!document.hidden) router.refresh(); }, 6000);
    return () => clearInterval(id);
  }, [router]);
  return <div className="card acc-notice no-print" role="status" style={{ marginTop: 16 }}>We are translating this report into English with AI. It takes under a minute and this page will update on its own. Meanwhile, the details are shown in Spanish.</div>;
}

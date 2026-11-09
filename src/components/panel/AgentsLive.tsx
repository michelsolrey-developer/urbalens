"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Mientras haya agentes trabajando, la vista general se actualiza sola cada pocos segundos. */
export function AgentsLive({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => { if (document.visibilityState === "visible") router.refresh(); }, 6000);
    return () => clearInterval(id);
  }, [active, router]);
  return null;
}

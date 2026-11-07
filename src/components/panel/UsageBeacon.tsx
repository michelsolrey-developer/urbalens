"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/** Apunta cada página del panel que se abre (solo la sección, sin parámetros) para la analítica de uso. */
export function UsageBeacon() {
  const path = usePathname();
  useEffect(() => {
    if (!path) return;
    const body = JSON.stringify({ path });
    try {
      if (!navigator.sendBeacon?.("/api/uso", new Blob([body], { type: "application/json" }))) void fetch("/api/uso", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
    } catch { /* la analítica nunca debe molestar */ }
  }, [path]);
  return null;
}

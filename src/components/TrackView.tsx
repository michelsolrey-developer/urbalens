"use client";
import { useEffect } from "react";
import { track, type FunnelStep } from "@/lib/funnel";

/** Apunta un paso del embudo al mostrarse (una vez por carga de página). */
export function TrackView({ step, kind }: { step: FunnelStep; kind?: "compra" | "alquiler" }) {
  useEffect(() => { track(step, { kind }); }, [step, kind]);
  return null;
}

"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { liveMatch, type LiveKind } from "@/lib/agency/live-core";

const GROUP_MS = 1500;

/**
 * Escucha los avisos en directo de la agencia (canal privado «agencia:<id>», solo miembros) y vuelve a pedir
 * la página al servidor cuando algo cambia. Los avisos no llevan contenido: los datos llegan por la vía de
 * siempre, con sus permisos. Agrupa los avisos seguidos y no hace nada con la pestaña oculta.
 */
export function LiveRefresh({ agencyId, kinds, id }: { agencyId: string | null; kinds?: LiveKind[]; id?: string }) {
  const router = useRouter();
  useEffect(() => {
    if (!agencyId) return;
    const sb = createClient();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let missed = false;
    let alive = true;
    const refresh = () => {
      if (document.visibilityState !== "visible") { missed = true; return; }
      if (timer) return;
      timer = setTimeout(() => { timer = undefined; router.refresh(); }, GROUP_MS);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && missed) { missed = false; router.refresh(); }
    };
    const channel = sb
      .channel(`agencia:${agencyId}`, { config: { private: true } })
      .on("broadcast", { event: "cambio" }, ({ payload }) => { if (liveMatch(payload, kinds, id)) refresh(); });
    sb.realtime.setAuth().then(() => { if (alive) channel.subscribe(); }).catch(() => { /* sin directo: la página sigue funcionando */ });
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      sb.removeChannel(channel);
    };
  }, [agencyId, id, kinds?.join(","), router]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

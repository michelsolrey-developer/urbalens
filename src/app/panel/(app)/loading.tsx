import { getT } from "@/i18n/server";
import { SkCard, SkHead, SkPage } from "@/components/panel/States";

/** Mientras llega cualquier página del panel: su forma, sin saltos al cargar. */
export default async function Loading() {
  const t = await getT();
  return (
    <SkPage label={t("Cargando…", "Loading…")}>
      <SkHead />
      <div className="dgrid"><SkCard lines={4} tall /><SkCard lines={3} tall /></div>
    </SkPage>
  );
}

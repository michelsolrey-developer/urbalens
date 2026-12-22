import { getT } from "@/i18n/server";
import { SkHead, SkPage, SkTable } from "@/components/panel/States";

export default async function Loading() {
  const t = await getT();
  return (
    <SkPage label={t("Cargando los clientes…", "Loading the clients…")}>
      <SkHead />
      <SkTable rows={6} cols={5} />
    </SkPage>
  );
}

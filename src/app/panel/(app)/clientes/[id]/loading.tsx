import { getT } from "@/i18n/server";
import { Sk, SkHead, SkPage, SkTable } from "@/components/panel/States";

export default async function Loading() {
  const t = await getT();
  return (
    <SkPage label={t("Cargando el cliente…", "Loading the client…")}>
      <SkHead />
      <div className="toolbar"><Sk h={96} r="var(--r-lg)" className="sk-grow" /></div>
      <SkTable rows={8} cols={6} />
    </SkPage>
  );
}

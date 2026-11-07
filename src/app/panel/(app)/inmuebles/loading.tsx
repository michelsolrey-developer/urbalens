import { getT } from "@/i18n/server";
import { Sk, SkHead, SkPage, SkTable } from "@/components/panel/States";

export default async function Loading() {
  const t = await getT();
  return (
    <SkPage label={t("Cargando la cartera…", "Loading the portfolio…")}>
      <SkHead />
      <div className="toolbar"><Sk h={42} r="var(--r-btn)" className="sk-grow" /><Sk w={180} h={42} r="var(--r-btn)" /><Sk w={160} h={42} r="var(--r-btn)" /><Sk w={90} h={42} r="var(--r-btn)" /></div>
      <SkTable rows={9} cols={6} />
    </SkPage>
  );
}

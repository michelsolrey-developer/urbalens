import { getT } from "@/i18n/server";
import { Sk, SkCard, SkHead, SkPage } from "@/components/panel/States";

export default async function Loading() {
  const t = await getT();
  return (
    <SkPage label={t("Cargando la analítica…", "Loading analytics…")}>
      <SkHead actions={0} />
      <div className="toolbar"><Sk w={260} h={36} r="var(--r-md)" /><Sk w={200} h={36} r="var(--r-md)" /></div>
      <div className="sk-kpis">{Array.from({ length: 4 }, (_, i) => <div key={i} className="dcard sk-col"><Sk w="60%" h={12} /><Sk w="40%" h={30} /></div>)}</div>
      <div className="dgrid"><SkCard lines={3} tall /><SkCard lines={3} tall /></div>
    </SkPage>
  );
}

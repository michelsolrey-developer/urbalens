import { getT } from "@/i18n/server";
import { Sk, SkCard, SkHead, SkPage } from "@/components/panel/States";

export default async function Loading() {
  const t = await getT();
  return (
    <SkPage label={t("Cargando el expediente…", "Loading the property file…")}>
      <SkHead actions={3} />
      <div className="two">
        <div className="stack"><SkCard lines={4} /><SkCard lines={3} /></div>
        <div className="stack">
          <div className="dcard sk-col"><Sk w="45%" h={18} /><div className="sk-gallery">{Array.from({ length: 4 }, (_, i) => <Sk key={i} h={92} r="var(--r-md)" />)}</div></div>
          <SkCard lines={2} />
        </div>
      </div>
    </SkPage>
  );
}

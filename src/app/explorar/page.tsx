import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Explorer } from "@/components/Explorer";
import type { Neighborhood } from "@/lib/neighborhoods";
import { getLang, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Find your area" : "Encuentra tu zona" };
}

export default async function ExplorePage() {
  const supabase = await createClient();
  const t = await getT();
  const { data } = await supabase.from("neighborhoods").select("id, name, district, grid_col, grid_row, metrics, metrics_source").order("id");
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="eyebrow">{t("Gratis · datos públicos de Barcelona", "Free · Barcelona public data")}</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,62px)" }}>{t("Encuentra", "Find")} <em>{t("tu lugar ideal.", "your ideal place.")}</em></h1>
        <p>{t("Elige lo que te importa y tu presupuesto. Te enseñamos qué barrios encajan y por qué.", "Choose what matters to you and your budget. We show you which neighbourhoods fit and why.")}</p>
      </section>
      <Explorer data={(data ?? []) as Neighborhood[]} />
    </div>
  );
}

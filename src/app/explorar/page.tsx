import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { Explorer } from "@/components/Explorer";
import type { Neighborhood } from "@/lib/neighborhoods";

export const metadata: Metadata = { title: "Encuentra tu zona" };

export default async function ExplorePage() {
  const supabase = await createClient();
  const { data } = await supabase.from("neighborhoods").select("id, name, district, grid_col, grid_row, metrics, metrics_source").order("id");
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="eyebrow">Gratis · datos públicos de Barcelona</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,62px)" }}>Encuentra <em>tu lugar ideal.</em></h1>
        <p>Elige lo que te importa y tu presupuesto. Te enseñamos qué barrios encajan y por qué.</p>
      </section>
      <Explorer data={(data ?? []) as Neighborhood[]} />
    </div>
  );
}

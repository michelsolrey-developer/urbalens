import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { RentChecker } from "@/components/RentChecker";

export const metadata: Metadata = { title: "¿Es legal este alquiler?" };

export default async function RentPage() {
  const supabase = await createClient();
  const [{ data: nbs }, { data: idx }] = await Promise.all([
    supabase.from("neighborhoods").select("id, name, metrics").order("name"),
    supabase.from("rent_index").select("neighborhood_id, period, eur_m2, source").order("period", { ascending: false }),
  ]);
  const items = (nbs ?? []).flatMap((n) => {
    const i = (idx ?? []).find((x) => x.neighborhood_id === n.id);
    if (!i) return [];
    return [{ id: n.id as number, name: n.name as string, indexEurM2: Number(i.eur_m2), avgEurM2: Number((n.metrics as { rent_eur_m2: number }).rent_eur_m2), source: i.source === "ilustrativo" ? "valor ilustrativo (pendiente del índice oficial)" : String(i.source) }];
  });
  return (
    <div className="wrap">
      <section className="hero" style={{ paddingBlock: "44px 22px" }}>
        <div className="eyebrow">Gratis · para inquilinos</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,62px)" }}>¿Es legal <em>este alquiler?</em></h1>
        <p>Barcelona es zona tensionada: la renta tiene límites. Compara lo que te piden antes de firmar.</p>
      </section>
      <RentChecker items={items} />
    </div>
  );
}

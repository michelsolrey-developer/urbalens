import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { RentChecker } from "@/components/RentChecker";
import { getLang, getT } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Is this rent legal?" : "¿Es legal este alquiler?" };
}

export default async function RentPage({ searchParams }: { searchParams: Promise<{ barrio?: string; m2?: string; renta?: string }> }) {
  const q = await searchParams;
  const supabase = await createClient();
  const t = await getT();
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
        <div className="eyebrow">{t("Gratis · para inquilinos", "Free · for tenants")}</div>
        <h1 style={{ fontSize: "clamp(36px,5.5vw,62px)" }}>{t("¿Es legal", "Is this")} <em>{t("este alquiler?", "rent legal?")}</em></h1>
        <p>{t("Barcelona es zona tensionada: la renta tiene límites. Compara lo que te piden antes de firmar.", "Barcelona is a rent-controlled area: rents have caps. Compare what you are asked for before you sign.")}</p>
      </section>
      <RentChecker items={items} initial={{ barrio: q.barrio, m2: Number(q.m2) || undefined, rent: Number(q.renta) || undefined }} />
    </div>
  );
}

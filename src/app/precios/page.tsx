import type { Metadata } from "next";
import { PricingPage } from "@/components/landing/Pricing";
import { getLang } from "@/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return en
    ? { title: "Pricing", description: "Individuals: single flat analysis for €9.99 and subscriptions from €19.99/month. Agencies: AI agents, property files and CRM from €199/month." }
    : { title: "Precios", description: "Particulares: análisis de un piso por 9,99 € y suscripciones desde 19,99 €/mes. Inmobiliarias: agentes de IA, expedientes y CRM desde 199 €/mes." };
}

export default function Page() {
  return <PricingPage />;
}

import type { Metadata } from "next";
import { PricingPage } from "@/components/landing/Pricing";

export const metadata: Metadata = {
  title: "Precios",
  description: "Particulares: análisis de un piso por 9,99 € y suscripciones desde 19,99 €/mes. Inmobiliarias: agentes de IA, expedientes y CRM desde 199 €/mes.",
};

export default function Page() {
  return <PricingPage />;
}

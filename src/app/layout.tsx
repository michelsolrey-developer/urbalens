import type { Metadata } from "next";
import "./globals.css";
import "./landing.css";
import { SiteChrome } from "@/components/SiteChrome";
import { UiEffects } from "@/components/UiEffects";
import { ErrorReporter } from "@/components/ErrorReporter";
import { LangProvider } from "@/i18n/client";
import { getLang } from "@/i18n/server";
import { fontVars } from "./fonts";

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getLang();
  return {
    title: { default: "Urbalens", template: "%s · Urbalens" },
    description: lang === "en"
      ? "The operating system for real estate agencies: AI agents and official public data for every property in Barcelona, with the source of every figure."
      : "Agentes de IA para inmobiliarias e información pública oficial de cada piso de Barcelona, con la fuente de cada dato.",
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://urbalens.com"),
    openGraph: { locale: lang === "en" ? "en_GB" : "es_ES" },
  };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} className={fontVars}>
      <body>
        <LangProvider lang={lang}>
          <SiteChrome>{children}</SiteChrome>
          <UiEffects />
          <ErrorReporter />
        </LangProvider>
      </body>
    </html>
  );
}

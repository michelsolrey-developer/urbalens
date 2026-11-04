import type { Metadata } from "next";
import "./globals.css";
import "./landing.css";
import { SiteChrome } from "@/components/SiteChrome";

export const metadata: Metadata = {
  title: { default: "Urbalens", template: "%s · Urbalens" },
  description: "Agentes de IA para inmobiliarias e información pública oficial de cada piso de Barcelona, con la fuente de cada dato.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://urbalens.com"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}

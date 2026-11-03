import type { Metadata } from "next";
import "./globals.css";
import "./landing.css";
import { SiteChrome } from "@/components/SiteChrome";

export const metadata: Metadata = {
  title: { default: "Urbalens · Conoce dónde vas a vivir", template: "%s · Urbalens" },
  description: "Información pública de barrios, edificios y pisos de Barcelona, ordenada y explicada. Encuentra tu lugar ideal y conoce el piso antes de firmar.",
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

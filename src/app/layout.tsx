import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Urbalens · Conoce dónde vas a vivir", template: "%s · Urbalens" },
  description: "Información pública de barrios, edificios y pisos de Barcelona, ordenada y explicada. Encuentra tu lugar ideal y conoce el piso antes de firmar.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://urbalens.com"),
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body>
        <header className="bar">
          <div className="wrap">
            <Link className="mark" href="/">Urbalens<span>.</span></Link>
            <nav className="main" aria-label="Principal">
              <Link href="/explorar">Encuentra tu zona</Link>
              <Link href="/alquiler">Alquiler</Link>
              <Link href="/#informe">Informe</Link>
              <Link href="/agencias">Agencias</Link>
              <Link href="/panel">Panel</Link>
              <Link href="/login">Entrar</Link>
            </nav>
          </div>
        </header>
        <main>{children}</main>
        <footer className="site">
          <div className="wrap">
            Urbalens ordena información pública oficial (Catastro, Open Data BCN, Generalitat, MITECO…) con la fuente de cada dato.
            Es información, no asesoramiento jurídico. <Link href="/fuentes">Ver todas las fuentes</Link>.
          </div>
        </footer>
      </body>
    </html>
  );
}

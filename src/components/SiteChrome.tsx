"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

/** Páginas con portada a pantalla completa: la cabecera va transparente encima. */
const COVER = new Set(["/", "/particulares"]);

/** Menú según el público: la portada es para agencias; las herramientas de particulares tienen el suyo. */
const B2C = ["/particulares", "/explorar", "/alquiler", "/informe", "/cuenta"];
const NAV_AGENCIAS = [
  ["/#agentes", "Agentes de IA"],
  ["/#plataforma", "Plataforma"],
  ["/precios#agencias", "Precios"],
  ["/particulares", "Para particulares"],
] as const;
const NAV_PARTICULARES = [
  ["/particulares#como-funciona", "Cómo funciona"],
  ["/explorar", "Encuentra tu zona"],
  ["/alquiler", "Alquiler"],
  ["/precios", "Precios"],
  ["/", "Para agencias"],
] as const;

/** Cabecera y pie de la web pública. El panel de agencias tiene su propio armazón. */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const b2c = B2C.some((p) => path === p || path.startsWith(`${p}/`));
  const NAV = b2c ? NAV_PARTICULARES : NAV_AGENCIAS;
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > (COVER.has(window.location.pathname) ? window.innerHeight * 0.6 : 8));
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  useEffect(() => setOpen(false), [path]);
  // El panel y los informes con la marca de una agencia llevan su propio armazón.
  if ((path.startsWith("/panel") && !path.startsWith("/panel/alta") && !path.startsWith("/panel/unirse")) || path.startsWith("/r/") || path.startsWith("/subir/") || path.startsWith("/poder/")) return <>{children}</>;

  return (
    <>
      {/* En la portada la cabecera va sobre la foto, transparente, hasta que se hace scroll. */}
      <header className={`bar${scrolled ? " scrolled" : ""}${COVER.has(path) ? " on-cover" : ""}${COVER.has(path) && !scrolled && !open ? " over" : ""}`}>
        <div className="wrap">
          <Link className="mark" href="/" aria-label="Urbalens, ir a la página principal">Urbalens<span>.</span></Link>
          <button type="button" className="menu-btn" aria-expanded={open} aria-controls="nav-main" onClick={() => setOpen((v) => !v)}>
            <span className="sr">Menú</span><i /><i />
          </button>
          <nav className={`main${open ? " open" : ""}`} id="nav-main" aria-label="Principal">
            {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
            <Link href="/login" className="nav-cta ghost">Entrar</Link>
            {b2c ? <Link href="/particulares#informe" className="nav-cta">Crear informe</Link> : <Link href="/panel/alta" className="nav-cta">Probar gratis</Link>}
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site">
        <div className="wrap foot">
          <div className="foot-brand">
            <Link className="mark" href="/">Urbalens<span>.</span></Link>
            <p>Información pública oficial sobre barrios, edificios y pisos de Barcelona, con la fuente de cada dato. Es información, no asesoramiento jurídico.</p>
          </div>
          <div><b>Producto</b><Link href="/particulares">Para particulares</Link><Link href="/particulares#informe">Informe de un piso</Link><Link href="/explorar">Encuentra tu zona</Link><Link href="/alquiler">¿Es legal este alquiler?</Link></div>
          <div><b>Agencias</b><Link href="/">Plataforma</Link><Link href="/panel/alta">Crear cuenta</Link><Link href="/panel/ajustes#api">API para el CRM</Link></div>
          <div><b>Transparencia</b><Link href="/fuentes">Fuentes de datos</Link><Link href="/#preguntas">Preguntas frecuentes</Link><Link href="/particulares#preguntas">Preguntas de particulares</Link><Link href="/privacidad">Privacidad</Link><Link href="/encargo-tratamiento">Encargo de tratamiento</Link></div>
        </div>
        <div className="wrap foot-legal">© {new Date().getFullYear()} Urbalens · Barcelona · Datos con licencia abierta de sus organismos (CC BY 4.0, ODbL y equivalentes).</div>
      </footer>
    </>
  );
}

"use client";
import Link from "@/i18n/Link";
import { Suspense, useEffect, useState } from "react";
import { usePath, useT } from "@/i18n/client";
import { LangSwitch } from "./LangSwitch";

/** Páginas con portada a pantalla completa: la cabecera va transparente encima. */
const COVER = new Set(["/", "/particulares"]);

/** Menú según el público: la portada es para agencias; las herramientas de particulares tienen el suyo. */
const B2C = ["/particulares", "/explorar", "/alquiler", "/informe", "/cuenta"];

/** Cabecera y pie de la web pública. El panel de agencias tiene su propio armazón. */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const t = useT();
  const path = usePath();
  const [scrolled, setScrolled] = useState(false);
  const b2c = B2C.some((p) => path === p || path.startsWith(`${p}/`));
  const NAV: [string, string][] = b2c
    ? [["/particulares#como-funciona", t("Cómo funciona", "How it works")], ["/explorar", t("Encuentra tu zona", "Find your area")], ["/alquiler", t("Alquiler", "Renting")], ["/precios", t("Precios", "Pricing")], ["/", t("Para agencias", "For agencies")]]
    : [["/#agentes", t("Agentes de IA", "AI agents")], ["/#plataforma", t("Plataforma", "Platform")], ["/precios#agencias", t("Precios", "Pricing")], ["/particulares", t("Para particulares", "For individuals")]];
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > (COVER.has(path) ? window.innerHeight * 0.6 : 8));
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  useEffect(() => setOpen(false), [path]);
  // El panel y los informes con la marca de una agencia llevan su propio armazón.
  if ((path.startsWith("/panel") && !path.startsWith("/panel/alta") && !path.startsWith("/panel/unirse")) || path.startsWith("/backoffice") || path.startsWith("/r/") || path.startsWith("/subir/") || path.startsWith("/poder/")) return <>{children}</>;

  return (
    <>
      {/* En la portada la cabecera va sobre la foto, transparente, hasta que se hace scroll. */}
      <header className={`bar${scrolled ? " scrolled" : ""}${COVER.has(path) ? " on-cover" : ""}${COVER.has(path) && !scrolled && !open ? " over" : ""}`}>
        <div className="wrap">
          <Link className="mark" href="/" aria-label={t("Urbalens, ir a la página principal", "Urbalens, go to the home page")}>Urbalens<span>.</span></Link>
          <button type="button" className="menu-btn" aria-expanded={open} aria-controls="nav-main" onClick={() => setOpen((v) => !v)}>
            <span className="sr">{t("Menú", "Menu")}</span><i /><i />
          </button>
          <nav className={`main${open ? " open" : ""}`} id="nav-main" aria-label={t("Principal", "Main")}>
            {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
            <Suspense><LangSwitch /></Suspense>
            <Link href="/login" className="nav-cta ghost">{t("Entrar", "Log in")}</Link>
            {b2c ? <Link href="/particulares#informe" className="nav-cta">{t("Crear informe", "Get a report")}</Link> : <Link href="/panel/alta" className="nav-cta">{t("Probar gratis", "Try it free")}</Link>}
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site">
        <div className={`wrap foot${COVER.has(path) ? " wide" : ""}`}>
          <div className="foot-brand">
            <Link className="mark" href="/">Urbalens<span>.</span></Link>
            <p>{t("Información pública oficial sobre barrios, edificios y pisos de Barcelona, con la fuente de cada dato. Es información, no asesoramiento jurídico.", "Official public information on Barcelona neighbourhoods, buildings and flats, with the source of every figure. It is information, not legal advice.")}</p>
            <Suspense><LangSwitch className="foot-lang" /></Suspense>
          </div>
          <div><b>{t("Producto", "Product")}</b><Link href="/particulares">{t("Para particulares", "For individuals")}</Link><Link href="/particulares#informe">{t("Informe de un piso", "Property report")}</Link><Link href="/explorar">{t("Encuentra tu zona", "Find your area")}</Link><Link href="/alquiler">{t("¿Es legal este alquiler?", "Is this rent legal?")}</Link></div>
          <div><b>{t("Agencias", "Agencies")}</b><Link href="/">{t("Plataforma", "Platform")}</Link><Link href="/panel/alta">{t("Crear cuenta", "Create an account")}</Link><Link href="/panel/ajustes/marca#api">{t("API para el CRM", "CRM API")}</Link></div>
          <div><b>{t("Transparencia", "Transparency")}</b><Link href="/fuentes">{t("Fuentes de datos", "Data sources")}</Link><Link href="/#preguntas">{t("Preguntas frecuentes", "FAQ")}</Link><Link href="/particulares#preguntas">{t("Preguntas de particulares", "FAQ for individuals")}</Link><Link href="/privacidad">{t("Privacidad", "Privacy")}</Link><Link href="/encargo-tratamiento">{t("Encargo de tratamiento", "Data processing agreement")}</Link></div>
        </div>
        <div className={`wrap foot-legal${COVER.has(path) ? " wide" : ""}`}>© {new Date().getFullYear()} Urbalens · Barcelona · {t("Datos con licencia abierta de sus organismos (CC BY 4.0, ODbL y equivalentes).", "Data under the open licences of their publishers (CC BY 4.0, ODbL and equivalent).")}</div>
      </footer>
    </>
  );
}

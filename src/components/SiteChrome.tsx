"use client";
import Link from "@/i18n/Link";
import { Suspense, useEffect, useState } from "react";
import { usePath, useT } from "@/i18n/client";
import { LangSwitch } from "./LangSwitch";

/** Páginas con portada a pantalla completa: la cabecera va transparente encima. */
const COVER = new Set(["/agencias"]);
/** Páginas a todo el ancho (cabecera y pie alineados con su contenido). */
const WIDE = new Set(["/", "/agencias"]);

/** Las dos webs: agencias (B2B) en /agencias y el alta; todo lo demás es para particulares. */
const B2B = ["/agencias", "/panel/alta", "/panel/unirse"];

/** Cabecera y pie de la web pública. El panel de agencias tiene su propio armazón. */
export function SiteChrome({ children }: { children: React.ReactNode }) {
  const t = useT();
  const path = usePath();
  const [scrolled, setScrolled] = useState(false);
  const b2b = B2B.some((p) => path === p || path.startsWith(`${p}/`));
  const NAV: [string, string][] = b2b
    ? [["/agencias#agentes", t("Agentes de IA", "AI agents")], ["/agencias#plataforma", t("Plataforma", "Platform")], ["/precios#agencias", t("Precios", "Pricing")], ["/agencias#preguntas", t("Preguntas", "FAQ")]]
    : [["/#informe", t("Informe de un piso", "Property report")], ["/explorar", t("Encuentra tu zona", "Find your area")], ["/alquiler", t("¿Es legal mi alquiler?", "Is my rent legal?")], ["/precios", t("Precios", "Pricing")]];
  // El menú queda abierto solo en la página donde se abrió: al navegar se cierra sin efecto ni render extra.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > (COVER.has(path) ? window.innerHeight * 0.6 : 8));
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, [path]);
  // El panel y los informes con la marca de una agencia llevan su propio armazón.
  if ((path.startsWith("/panel") && !path.startsWith("/panel/alta") && !path.startsWith("/panel/unirse")) || path.startsWith("/backoffice") || path.startsWith("/r/") || path.startsWith("/subir/") || path.startsWith("/poder/") || path.startsWith("/visita/") || path.startsWith("/propietario/") || path.startsWith("/propuesta/")) return <>{children}</>;
  // Entrar y elegir contraseña van a pantalla completa, sin menú ni pie (ver AuthShell).
  if (path === "/login" || path === "/clave") return <>{children}</>;

  return (
    <>
      {/* En la portada la cabecera va sobre la foto, transparente, hasta que se hace scroll. */}
      <header className={`bar${scrolled ? " scrolled" : ""}${COVER.has(path) ? " on-cover" : ""}${COVER.has(path) && !scrolled && !open ? " over" : ""}`}>
        {/* Las dos webs de Urbalens: para quien busca piso y para inmobiliarias. */}
        <div className="aud">
          <div className={`wrap${WIDE.has(path) ? " wide" : ""}`}>
            <nav aria-label={t("Elige tu perfil", "Choose your profile")} className="aud-seg">
              <Link href="/" aria-current={!b2b ? "page" : undefined}>{t("Particulares", "Individuals")}</Link>
              <Link href="/agencias" aria-current={b2b ? "page" : undefined}>{t("Agencias", "Agencies")}</Link>
            </nav>
            <Suspense><LangSwitch className="aud-lang" /></Suspense>
          </div>
        </div>
        <div className={`wrap${WIDE.has(path) ? " wide" : ""}`}>
          <Link className="mark" href={b2b ? "/agencias" : "/"} aria-label={b2b ? t("Urbalens para agencias, ir a su portada", "Urbalens for agencies, go to its home page") : t("Urbalens, ir a la página principal", "Urbalens, go to the home page")}>Urbalens<span>.</span>{b2b && <em>{t("para agencias", "for agencies")}</em>}</Link>
          <button type="button" className="menu-btn" aria-expanded={open} aria-controls="nav-main" onClick={() => setOpenAt(open ? null : path)}>
            <span className="sr">{t("Menú", "Menu")}</span><i /><i />
          </button>
          <nav className={`main${open ? " open" : ""}`} id="nav-main" aria-label={t("Principal", "Main")}>
            {NAV.map(([href, label]) => <Link key={href} href={href}>{label}</Link>)}
            {b2b ? <Link href="/login?tipo=agencia" className="nav-cta ghost">{t("Acceso agencias", "Agency login")}</Link> : <Link href="/cuenta" className="nav-cta ghost">{t("Mis informes", "My reports")}</Link>}
            {b2b ? <Link href="/panel/alta" className="nav-cta">{t("Probar gratis", "Try it free")}</Link> : <Link href="/#informe" className="nav-cta acc">{t("Crear informe", "Get a report")}</Link>}
          </nav>
        </div>
      </header>
      <main>{children}</main>
      <footer className="site">
        <div className={`wrap foot${WIDE.has(path) ? " wide" : ""}`}>
          <div className="foot-brand">
            <Link className="mark" href="/">Urbalens<span>.</span></Link>
            <p>{t("Información pública oficial sobre pisos, edificios y barrios, con la fuente de cada dato: completa en Barcelona y con las fuentes estatales en el resto de España. Es información, no asesoramiento jurídico.", "Official public information on flats, buildings and neighbourhoods, with the source of every figure: complete in Barcelona and with national sources across the rest of Spain. It is information, not legal advice.")}</p>
          </div>
          <div><b>{t("Producto", "Product")}</b><Link href="/">{t("Para particulares", "For individuals")}</Link><Link href="/#informe">{t("Informe de un piso", "Property report")}</Link><Link href="/explorar">{t("Encuentra tu zona", "Find your area")}</Link><Link href="/alquiler">{t("¿Es legal este alquiler?", "Is this rent legal?")}</Link></div>
          <div><b>{t("Agencias", "Agencies")}</b><Link href="/agencias">{t("Plataforma", "Platform")}</Link><Link href="/panel/alta">{t("Crear cuenta", "Create an account")}</Link><Link href="/panel/ajustes/marca#api">{t("API para el CRM", "CRM API")}</Link></div>
          <div><b>{t("Transparencia", "Transparency")}</b><Link href="/fuentes">{t("Fuentes de datos", "Data sources")}</Link><Link href="/#preguntas">{t("Preguntas de particulares", "FAQ for individuals")}</Link><Link href="/agencias#preguntas">{t("Preguntas de agencias", "FAQ for agencies")}</Link><Link href="/privacidad">{t("Privacidad", "Privacy")}</Link><Link href="/encargo-tratamiento">{t("Encargo de tratamiento", "Data processing agreement")}</Link></div>
        </div>
        <div className={`wrap foot-legal${WIDE.has(path) ? " wide" : ""}`}>© {new Date().getFullYear()} Urbalens · Barcelona · {t("Datos con licencia abierta de sus organismos (CC BY 4.0, ODbL y equivalentes).", "Data under the open licences of their publishers (CC BY 4.0, ODbL and equivalent).")}</div>
      </footer>
    </>
  );
}

"use client";
import Link from "@/i18n/Link";
import { ROLE_LABEL } from "@/lib/agency/roles-core";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { usePath, useT } from "@/i18n/client";
import { LangSwitch } from "@/components/LangSwitch";
import { useLayoutEffect, useRef, useState } from "react";
import { GlobalSearch } from "./GlobalSearch";
import { UsageBeacon } from "./UsageBeacon";
import { NotificationBell } from "./NotificationBell";
import { IcAgent, IcAlert, IcBriefcase, IcCalendar, IcChart, IcChat, IcContacts, IcFunnel, IcGlobe, IcGrid, IcHome, IcKey, IcLogout, IcMenu, IcPlus, IcSettings, IcShare, IcShield, IcUpload, IcUsers, IcWrench, IcInbox } from "./Icons";
import { firstName } from "@/lib/agency/analytics-core";
import { pauseAgentsAction, resumeAgentsAction } from "@/app/panel/agent-actions";

type Props = {
  agency: { name: string; logo_url: string | null; brand_color: string; plan: string };
  user: { email: string | null; role: string };
  counts: { assets: number; red: number; pending: number; agentRuns?: number; inbox?: number };
  notice?: { level: "info" | "red"; text: string } | null;
  /** Solo los superadmins de Urbalens ven el enlace al backoffice. */
  superadmin?: boolean;
  /** Avisos sin leer de esta persona (la campana se actualiza sola después). */
  unread?: number;
  /** Agentes activos de la agencia y si están parados (para el botón «Parar agentes»). */
  agents?: { paused: boolean; reason: string | null } | null;
  children: React.ReactNode;
};


/** Armazón del panel: barra lateral fija (desplegable en móvil) y barra superior con buscador. */
export function AppChrome({ agency, user, counts, notice, superadmin = false, unread = 0, agents = null, children }: Props) {
  const t = useT();
  const ROLE = Object.fromEntries(Object.entries(ROLE_LABEL).map(([k, v]) => [k, t(...v)])) as Record<string, string>;
  const path = usePath();
  const sp = useSearchParams();
  // El menú queda abierto solo en la página donde se abrió: al navegar se cierra sin efecto ni render extra.
  const here = `${path}?${sp?.toString() ?? ""}`;
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === here;
  const navRef = useRef<HTMLElement>(null);
  // Indicador de la sección activa: se desliza de una a otra al navegar (sin JavaScript, cada enlace marca su fondo).
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const place = () => {
      const on = nav.querySelector<HTMLElement>("a.on");
      if (!on) { nav.classList.remove("nav-ind"); return; }
      const top = on.getBoundingClientRect().top - nav.getBoundingClientRect().top;
      nav.style.setProperty("--nav-y", `${top}px`);
      nav.style.setProperty("--nav-h", `${on.offsetHeight}px`);
      if (!nav.classList.contains("nav-ind")) {
        nav.classList.add("nav-ind", "nav-init");
        requestAnimationFrame(() => requestAnimationFrame(() => nav.classList.remove("nav-init")));
      }
    };
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [path, sp]);

  const nivel = sp.get("nivel");
  type Item = [string, string, React.FC<{ size?: number }>, boolean, React.ReactNode?];
  const top: Item[] = [
    ["/panel", t("Vista general", "Overview"), IcGrid, path === "/panel"],
    ["/panel/analitica", t("Analítica", "Analytics"), IcChart, path === "/panel/analitica"],
  ];
  const groups: [string, string, Item[]][] = [
    ["nav-ia", t("IA", "AI"), [
      ["/panel/asistente", t("Asistente", "Assistant"), IcChat, path === "/panel/asistente"],
      ["/panel/agentes", t("Agentes", "Agents"), IcAgent, path.startsWith("/panel/agentes"), counts.agentRuns ? <span key="ag" className="badge warn">{counts.agentRuns}</span> : null],
    ]],
    ["nav-cartera", t("Cartera", "Portfolio"), [
      ["/panel/inmuebles", t("Inmuebles", "Properties"), IcHome, path === "/panel/inmuebles" && !nivel, counts.assets ? <span className="badge">{counts.assets}</span> : null],
      ["/panel/inmuebles?nivel=red", t("Alertas", "Alerts"), IcAlert, path === "/panel/inmuebles" && nivel === "red", counts.red ? <span className="badge red">{counts.red}</span> : null],
      ["/panel/clientes", t("Clientes", "Clients"), IcBriefcase, path.startsWith("/panel/clientes")],
      ["/panel/inmuebles/nuevo", t("Añadir inmueble", "Add property"), IcPlus, path === "/panel/inmuebles/nuevo"],
      ["/panel/importar", t("Importar del CRM", "Import from CRM"), IcUpload, path === "/panel/importar", counts.pending ? <span className="badge warn">{counts.pending}</span> : null],
      ["/panel/compartidos", t("Informes compartidos", "Shared reports"), IcShare, path === "/panel/compartidos"],
    ]],
    ["nav-crm", "CRM", [
      ["/panel/contactos", t("Contactos", "Contacts"), IcContacts, path.startsWith("/panel/contactos")],
      ["/panel/leads", t("Oportunidades", "Opportunities"), IcFunnel, path === "/panel/leads"],
      ["/panel/captacion", t("Captación", "Acquisition"), IcKey, path === "/panel/captacion"],
    ]],
    ["nav-gestion", t("Gestión", "Management"), [
      ["/panel/bandeja", t("Bandeja", "Inbox"), IcInbox, path.startsWith("/panel/bandeja"), counts.inbox ? <span key="bj" className="badge red" aria-label={t(`${counts.inbox} casos te necesitan`, `${counts.inbox} cases need you`)}>{counts.inbox}</span> : null],
      ["/panel/alquileres", t("Alquileres", "Rentals"), IcCalendar, path.startsWith("/panel/alquileres")],
      ["/panel/proveedores", t("Proveedores", "Suppliers"), IcWrench, path.startsWith("/panel/proveedores")],
    ]],
  ];
  const second: [string, string, React.FC<{ size?: number }>, boolean][] = [
    ["/panel/equipo", t("Equipo", "Team"), IcUsers, path === "/panel/equipo"],
    ["/panel/ajustes", t("Ajustes", "Settings"), IcSettings, path.startsWith("/panel/ajustes")],
    ["/", t("Ver la web", "View website"), IcGlobe, false],
    ...(superadmin ? [["/backoffice", "Backoffice", IcShield, false] as [string, string, React.FC<{ size?: number }>, boolean]] : []),
  ];
  const initial = (user.email ?? "?").slice(0, 1).toUpperCase();

  return (
    <div className={`app${open ? " nav-open" : ""}`}>
      <aside className="app-side" aria-label={t("Menú del panel", "Dashboard menu")}>
        <Link href="/panel" className="app-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {agency.logo_url ? <img src={agency.logo_url} alt="" /> : <span className="sw" style={{ background: agency.brand_color }} aria-hidden="true">{agency.name.slice(0, 1)}</span>}
          <span>{agency.name}</span>
        </Link>
        <nav className="app-nav" ref={navRef}>
          {top.map(([href, label, Icon, on, badge]) => (
            <Link key={href} href={href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}><Icon /><span>{label}</span>{badge}</Link>
          ))}
          {groups.map(([id, title, items]) => (
            <div key={id} className="app-nav-group" role="group" aria-labelledby={id}>
              <span id={id} className="app-nav-label">{title}</span>
              {items.map(([href, label, Icon, on, badge]) => (
                <Link key={href} href={href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}><Icon /><span>{label}</span>{badge}</Link>
              ))}
            </div>
          ))}
          <hr />
          {second.map(([href, label, Icon, on]) => (
            <Link key={href} href={href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}><Icon /><span>{label}</span></Link>
          ))}
          <form action="/auth/logout" method="post"><button type="submit"><IcLogout /><span>{t("Salir", "Log out")}</span></button></form>
        </nav>
        <div className="app-user">
          <span className="av" aria-hidden="true">{initial}</span>
          <div><b>{user.email}</b><span>{ROLE[user.role] ?? user.role} · {t("plan", "plan")} {agency.plan === "prueba" ? t("prueba", "trial") : agency.plan}</span></div>
        </div>
        <div className="app-powered">{t("con", "with")} <b>Urbalens</b><Suspense><LangSwitch className="app-lang" /></Suspense></div>
      </aside>
      <button type="button" className="app-scrim" aria-label={t("Cerrar menú", "Close menu")} onClick={() => setOpenAt(null)} />
      <div className="app-main">
        <header className="app-top">
          <button type="button" className="app-burger" aria-label={t("Abrir menú", "Open menu")} aria-expanded={open} onClick={() => setOpenAt(here)}><IcMenu /></button>
          <GlobalSearch />
          <Link href="/agencias" className="app-link">{t("Ver web", "Website")}</Link>
          {agents && (agents.paused
            ? <form action={resumeAgentsAction}><button type="submit" className="app-stop paused" title={agents.reason ?? undefined}><i aria-hidden="true" /><span className="app-stop-l">{t("Agentes parados · Reanudar", "Agents stopped · Resume")}</span><span className="app-stop-s">{t("Reanudar", "Resume")}</span></button></form>
            : <form action={pauseAgentsAction}><button type="submit" className="app-stop" title={t("Para todos los agentes al momento: no se envía nada más", "Stops all agents at once: nothing else is sent")}><i aria-hidden="true" /><span className="app-stop-l">{t("Parar agentes", "Stop agents")}</span><span className="app-stop-s">{t("Parar", "Stop")}</span></button></form>)}
          <Link href="/panel/nuevo" className="btn acc app-new" aria-label={t("Nuevo: contacto, inmueble o visita", "New: contact, property or visit")} title={t("Nuevo: contacto, inmueble o visita", "New: contact, property or visit")}><IcPlus size={18} /><span>{t("Nuevo", "New")}</span></Link>
          <NotificationBell initial={unread} />
          <Link href="/panel/inmuebles?nivel=red" className="app-icbtn app-alerts" aria-label={t(`${counts.red} inmuebles con alertas`, `${counts.red} properties with alerts`)} title={t("Alertas", "Alerts")}><IcAlert size={18} />{counts.red > 0 && <i>{counts.red > 99 ? "99+" : counts.red}</i>}</Link>
          <span className="app-hello">{firstName(user.email) ? `${t("Hola,", "Hi,")} ${firstName(user.email)}` : t("Hola", "Hi")}<span className="av" aria-hidden="true">{initial}</span></span>
        </header>
        {agents?.paused && agents.reason && <div className="app-notice red" role="status"><span>{agents.reason} {t("Lo que llegue se queda en «Por aprobar».", "Anything new stays in «To approve».")}</span><Link href="/panel/agentes/interesados?v=propuestas">{t("Ver", "View")}</Link></div>}
        {notice && <div className={`app-notice ${notice.level}`} role="status"><span>{notice.text}</span><Link href="/precios#agencias">{t("Ver planes", "See plans")}</Link></div>}
        <main className="app-content">{children}</main>
        <UsageBeacon />
      </div>
    </div>
  );
}

export function PageTitle({ title, sub, actions }: { title: string; sub?: string; actions?: React.ReactNode }) {
  return (
    <div className="pg-head">
      <div><h1>{title}</h1>{sub && <p>{sub}</p>}</div>
      {actions && <div className="pg-actions">{actions}</div>}
    </div>
  );
}

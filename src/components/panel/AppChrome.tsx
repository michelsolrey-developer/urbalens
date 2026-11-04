"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { IcAlert, IcBrush, IcChart, IcChat, IcContacts, IcFunnel, IcGlobe, IcGrid, IcHome, IcLogout, IcMenu, IcPlus, IcSearch, IcShare, IcUpload, IcUsers } from "./Icons";

type Props = {
  agency: { name: string; logo_url: string | null; brand_color: string; plan: string };
  user: { email: string | null; role: string };
  counts: { assets: number; red: number; pending: number };
  notice?: { level: "info" | "red"; text: string } | null;
  children: React.ReactNode;
};

const ROLE: Record<string, string> = { owner: "Propietario", admin: "Administrador", agent: "Agente" };

/** Armazón del panel: barra lateral fija (desplegable en móvil) y barra superior con buscador. */
export function AppChrome({ agency, user, counts, notice, children }: Props) {
  const path = usePathname();
  const sp = useSearchParams();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [path, sp]);

  const nivel = sp.get("nivel");
  const main: [string, string, React.FC<{ size?: number }>, boolean, React.ReactNode?][] = [
    ["/panel", "Vista general", IcGrid, path === "/panel"],
    ["/panel/analitica", "Analítica", IcChart, path === "/panel/analitica"],
    ["/panel/asistente", "Asistente", IcChat, path === "/panel/asistente", <span className="badge new">IA</span>],
    ["/panel/inmuebles", "Inmuebles", IcHome, path === "/panel/inmuebles" && !nivel, counts.assets ? <span className="badge">{counts.assets}</span> : null],
    ["/panel/inmuebles?nivel=red", "Alertas", IcAlert, path === "/panel/inmuebles" && nivel === "red", counts.red ? <span className="badge red">{counts.red}</span> : null],
    ["/panel/inmuebles/nuevo", "Añadir inmueble", IcPlus, path === "/panel/inmuebles/nuevo"],
    ["/panel/importar", "Importar del CRM", IcUpload, path === "/panel/importar", counts.pending ? <span className="badge warn">{counts.pending}</span> : null],
    ["/panel/compartidos", "Informes compartidos", IcShare, path === "/panel/compartidos"],
  ];
  const crm: [string, string, React.FC<{ size?: number }>, boolean][] = [
    ["/panel/contactos", "Contactos", IcContacts, path.startsWith("/panel/contactos")],
    ["/panel/leads", "Oportunidades", IcFunnel, path === "/panel/leads"],
  ];
  const second: [string, string, React.FC<{ size?: number }>, boolean][] = [
    ["/panel/equipo", "Equipo", IcUsers, path === "/panel/equipo"],
    ["/panel/ajustes", "Marca e integración", IcBrush, path === "/panel/ajustes"],
    ["/", "Ver la web", IcGlobe, false],
  ];
  const initial = (user.email ?? "?").slice(0, 1).toUpperCase();

  return (
    <div className={`app${open ? " nav-open" : ""}`}>
      <aside className="app-side" aria-label="Menú del panel">
        <Link href="/panel" className="app-logo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {agency.logo_url ? <img src={agency.logo_url} alt="" /> : <span className="sw" style={{ background: agency.brand_color }} aria-hidden="true">{agency.name.slice(0, 1)}</span>}
          <span>{agency.name}</span>
        </Link>
        <nav className="app-nav">
          {main.map(([href, label, Icon, on, badge]) => (
            <Link key={href} href={href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}><Icon /><span>{label}</span>{badge}</Link>
          ))}
          <div className="app-nav-group" role="group" aria-labelledby="nav-crm">
            <span id="nav-crm" className="app-nav-label">CRM</span>
            {crm.map(([href, label, Icon, on]) => (
              <Link key={href} href={href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}><Icon /><span>{label}</span></Link>
            ))}
          </div>
          <hr />
          {second.map(([href, label, Icon, on]) => (
            <Link key={href} href={href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}><Icon /><span>{label}</span></Link>
          ))}
          <form action="/auth/logout" method="post"><button type="submit"><IcLogout /><span>Salir</span></button></form>
        </nav>
        <div className="app-user">
          <span className="av" aria-hidden="true">{initial}</span>
          <div><b>{user.email}</b><span>{ROLE[user.role] ?? user.role} · plan {agency.plan}</span></div>
        </div>
        <div className="app-powered">con <b>Urbalens</b></div>
      </aside>
      <button type="button" className="app-scrim" aria-label="Cerrar menú" onClick={() => setOpen(false)} />
      <div className="app-main">
        <header className="app-top">
          <button type="button" className="app-burger" aria-label="Abrir menú" aria-expanded={open} onClick={() => setOpen(true)}><IcMenu /></button>
          <form action="/panel/inmuebles" className="app-search" role="search">
            <input name="q" placeholder="Buscar inmueble, dirección o referencia…" aria-label="Buscar inmuebles" defaultValue={path === "/panel/inmuebles" ? sp.get("q") ?? "" : ""} />
            <button type="submit" aria-label="Buscar"><IcSearch size={18} /></button>
          </form>
          <Link href="/" className="app-link">Ver web</Link>
          <Link href="/panel/inmuebles/nuevo" className="app-icbtn" aria-label="Añadir inmueble" title="Añadir inmueble"><IcPlus size={18} /></Link>
          <Link href="/panel/inmuebles?nivel=red" className="app-icbtn" aria-label={`${counts.red} inmuebles con alertas`} title="Alertas"><IcAlert size={18} />{counts.red > 0 && <i>{counts.red > 99 ? "99+" : counts.red}</i>}</Link>
          <span className="app-hello">Hola, {(user.email ?? "").split("@")[0]}<span className="av" aria-hidden="true">{initial}</span></span>
        </header>
        {notice && <div className={`app-notice ${notice.level}`} role="status"><span>{notice.text}</span><Link href="/precios#agencias">Ver planes</Link></div>}
        <main className="app-content">{children}</main>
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

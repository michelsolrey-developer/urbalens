import Link from "next/link";
import type { Membership } from "@/lib/agency/service";

const NAV = [
  ["/panel", "Cartera"],
  ["/panel/inmuebles/nuevo", "Añadir inmueble"],
  ["/panel/importar", "Importar del CRM"],
  ["/panel/equipo", "Equipo"],
  ["/panel/ajustes", "Marca e integración"],
] as const;

export function PanelShell({ m, current, children }: { m: Membership; current: string; children: React.ReactNode }) {
  return (
    <div className="wrap" style={{ paddingBottom: 48 }}>
      <div className="pnl-head">
        <div className="brand">
          {m.agency.logo_url
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={m.agency.logo_url} alt="" />
            : <span className="sw" style={{ background: m.agency.brand_color }} aria-hidden="true" />}
          <h1>{m.agency.name}</h1>
        </div>
        <span className="chip">{m.role === "owner" ? "Propietario" : m.role === "admin" ? "Administrador" : "Agente"} · plan {m.agency.plan}</span>
      </div>
      <nav className="pnl-nav" aria-label="Panel de la agencia">
        {NAV.map(([href, label]) => <Link key={href} href={href} aria-current={current === href ? "page" : undefined}>{label}</Link>)}
      </nav>
      {children}
    </div>
  );
}

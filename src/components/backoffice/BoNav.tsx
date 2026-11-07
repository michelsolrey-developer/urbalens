"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS: [string, string][] = [["/backoffice", "Inicio"], ["/backoffice/errores", "Errores"], ["/backoffice/analitica", "Analítica de uso"]];

/** Navegación del backoffice con la sección activa marcada. */
export function BoNav() {
  const path = usePathname();
  return (
    <nav className="bo-nav" aria-label="Backoffice">
      {ITEMS.map(([href, label]) => {
        const on = href === "/backoffice" ? path === href : path.startsWith(href);
        return <Link key={href} href={href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>{label}</Link>;
      })}
    </nav>
  );
}

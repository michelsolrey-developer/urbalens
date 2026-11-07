import Link from "next/link";
import { errorSummary, usage } from "@/lib/backoffice/data";
import { IcAlert, IcChart, IcChevron } from "@/components/panel/Icons";

/** Inicio del backoffice: una tarjeta por área. */
export default async function BackofficeHome() {
  const [e, u] = await Promise.all([errorSummary(), usage(30)]);
  const cards = [
    {
      href: "/backoffice/errores", icon: IcAlert, title: "Monitorización de errores", tone: e.open ? "warn" : "ok",
      text: "Fallos del servidor y del navegador agrupados, con la página, la agencia afectada y cuántas veces se repiten. También el estado de las fuentes oficiales.",
      meta: [`${e.open} abierto${e.open === 1 ? "" : "s"}`, `${e.new24} nuevo${e.new24 === 1 ? "" : "s"} en 24 h`, e.sourcesDown ? `${e.sourcesDown} fuente${e.sourcesDown === 1 ? "" : "s"} con fallos` : "Fuentes oficiales al día"],
    },
    {
      href: "/backoffice/analitica", icon: IcChart, title: "Analítica de uso", tone: "",
      text: "Quién usa el panel y qué usa: personas y agencias activas, secciones más visitadas, funciones de IA y el estado de cada agencia (prueba, caducada o de pago).",
      meta: [`${u.active.users_7d} persona${u.active.users_7d === 1 ? "" : "s"} activa${u.active.users_7d === 1 ? "" : "s"} en 7 días`, `${u.active.agencies_7d} agencia${u.active.agencies_7d === 1 ? "" : "s"} activa${u.active.agencies_7d === 1 ? "" : "s"} en 7 días`],
    },
  ];
  return (
    <>
      <div className="pg-head"><div><h1>Backoffice</h1><p>Cómo está funcionando Urbalens y cómo lo usan las agencias.</p></div></div>
      <div className="set-grid">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="dcard set-card">
            <span className={`set-ic${c.tone ? ` bo-${c.tone}` : ""}`}><c.icon size={22} /></span>
            <span className="set-body"><b>{c.title}</b><span>{c.text}</span><span className="set-meta">{c.meta.map((x) => <i key={x}>{x}</i>)}</span></span>
            <IcChevron size={18} />
          </Link>
        ))}
      </div>
    </>
  );
}

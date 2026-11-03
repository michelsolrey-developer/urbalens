"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

/* Tablas de precios. Particulares con IVA incluido; inmobiliarias sin IVA. */

type Plan = { id: string; eyebrow: string; name: string; price: string; unit: string; per?: string; fit: string; items: string[]; cta: [string, string]; hl?: boolean; badge?: string };

const REPORT = ["Informe completo del piso con la fuente de cada dato", "Edificio, ITE, certificado energético y pisos turísticos", "Riesgos, urbanismo, ruido, aire y lo que va a cambiar alrededor", "Coste real de vivir ahí durante 10 años", "Lector de actas y documentos con IA", "Preguntas concretas para la visita"];

const B2C: Plan[] = [
  { id: "piso", eyebrow: "Pago único", name: "Análisis de un piso", price: "9,99 €", unit: "por piso", fit: "Ya tienes un piso en mente. El 27 % de los compradores decide tras una sola visita.", items: REPORT, cta: ["Analizar un piso", "/#informe"] },
  { id: "mensual", eyebrow: "Suscripción", name: "Mensual", price: "19,99 €", unit: "/mes", per: "6,66 € por piso", fit: "Para quien alquila: un inquilino visita de 2 a 4 viviendas.", items: ["Hasta 3 análisis de pisos al mes", "Todo lo del análisis de un piso, en cada uno", "Sin nota simple incluida: añádela cuando la necesites"], cta: ["Crear cuenta gratis", "/login"], hl: true, badge: "Ideal para alquilar" },
  { id: "plus", eyebrow: "Suscripción", name: "Plus", price: "29,99 €", unit: "/mes", per: "Análisis ilimitados", fit: "Para quien compra: un comprador visita de 5 a 10 viviendas.", items: ["Análisis ilimitados", "Todo lo del análisis de un piso, en cada uno", "Sin nota simple incluida: añádela cuando la necesites"], cta: ["Crear cuenta gratis", "/login"], badge: "Ideal para comprar" },
];

const AGENCY = ["Expediente de cada inmueble con alertas de caducidad", "Asistente de IA: dirección, validación catastral y respuestas con fuente", "Lector de nota simple, cédula, ITE, IBI y certificados", "Informes con tu marca y el comentario firmado del agente", "Importación desde tu CRM y API", "Equipo con roles"];

const B2B: Plan[] = [
  { id: "lite", eyebrow: "Lite", name: "Hasta 10 activos", price: "199 €", unit: "/mes + IVA", per: "19,90 € por activo", fit: "Agencias pequeñas o un equipo que empieza con su cartera exclusiva.", items: ["Hasta 10 inmuebles activos, en venta y alquiler", ...AGENCY], cta: ["Crear cuenta de agencia", "/panel/alta"] },
  { id: "growth", eyebrow: "Growth", name: "Hasta 50 activos", price: "499 €", unit: "/mes + IVA", per: "9,98 € por activo", fit: "Agencias con cartera activa y varios agentes.", items: ["Hasta 50 inmuebles activos, en venta y alquiler", ...AGENCY], cta: ["Crear cuenta de agencia", "/panel/alta"], hl: true, badge: "Más completo" },
  { id: "plus-b2b", eyebrow: "Plus", name: "Más de 50 activos", price: "A medida", unit: "", fit: "Redes de oficinas, promotoras y gestoras de carteras grandes.", items: ["Más de 50 inmuebles activos, en venta y alquiler", "Todo lo del plan Growth", "Integración con tu CRM y puesta en marcha acompañada"], cta: ["Hablemos", "mailto:contacto@urbalens.com?subject=Plan%20Plus%20para%20agencias"] },
];

function Card({ p, i }: { p: Plan; i: number }) {
  const external = p.cta[1].startsWith("mailto:");
  return (
    <div className={`card pr-card${p.hl ? " hl" : ""}`} style={{ "--i": i } as React.CSSProperties}>
      {p.badge && <span className="pr-badge">{p.badge}</span>}
      <div className="eyebrow">{p.eyebrow}</div>
      <h3>{p.name}</h3>
      <div className="pr-price"><b>{p.price}</b>{p.unit && <span>{p.unit}</span>}</div>
      <div className="pr-per">{p.per ?? " "}</div>
      <p className="pr-fit">{p.fit}</p>
      <ul>{p.items.map((x) => <li key={x}>{x}</li>)}</ul>
      {external ? <a className={`btn ${p.hl ? "acc" : "ghost"}`} href={p.cta[1]}>{p.cta[0]}</a> : <Link className={`btn ${p.hl ? "acc" : "ghost"}`} href={p.cta[1]}>{p.cta[0]}</Link>}
    </div>
  );
}

/** Selector Particulares / Inmobiliarias. Con «#agencias» en la URL abre directamente el de agencias. */
export function PricingTables() {
  const [tab, setTab] = useState<"b2c" | "b2b">("b2c");
  useEffect(() => {
    const sync = () => setTab(location.hash === "#agencias" ? "b2b" : "b2c");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const pick = (t: "b2c" | "b2b") => { setTab(t); history.replaceState(null, "", t === "b2b" ? "#agencias" : location.pathname); };
  const plans = tab === "b2c" ? B2C : B2B;
  return (
    <>
      <div className="pr-switch" role="tablist" aria-label="Tipo de cliente">
        <button type="button" role="tab" aria-selected={tab === "b2c"} onClick={() => pick("b2c")}>Particulares</button>
        <button type="button" role="tab" aria-selected={tab === "b2b"} onClick={() => pick("b2b")}>Inmobiliarias</button>
        <i className={tab === "b2b" ? "r" : ""} aria-hidden="true" />
      </div>
      <p className="pr-vat">{tab === "b2c" ? "Precios con IVA incluido. Crea tu cuenta gratis y prueba con 3 informes completos." : "Precios sin IVA. Activos = inmuebles en cartera, en venta o en alquiler. Empieza con 30 días de prueba gratis, hasta 10 activos."}</p>
      <div className="pr-grid" role="tabpanel" key={tab}>{plans.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div>
    </>
  );
}

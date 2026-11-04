"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

/*
 * Página de precios con dos canales: particulares (IVA incluido) e inmobiliarias (sin IVA).
 * Todo el contenido cambia con la pestaña; «#agencias» en la URL abre directamente el de inmobiliarias.
 */

type Tab = "b2c" | "b2b";
type Plan = { id: string; eyebrow: string; name: string; price: string; unit: string; per?: string; fit: string; items: string[]; cta: [string, string]; hl?: boolean; badge?: string };

const REPORT = ["Informe completo del piso con la fuente de cada dato", "Edificio, ITE, certificado energético y pisos turísticos", "Riesgos, urbanismo, ruido, aire y lo que va a cambiar alrededor", "Coste real de vivir ahí durante 10 años", "Asistente de IA para preguntar sobre el piso", "Descarga en PDF y enlace para compartir"];

const B2C: Plan[] = [
  { id: "piso", eyebrow: "Pago único", name: "Análisis de un piso", price: "9,99 €", unit: "por piso", fit: "Ya tienes un piso en mente. El 27 % de los compradores decide tras una sola visita.", items: REPORT, cta: ["Analizar un piso", "/particulares#informe"] },
  { id: "mensual", eyebrow: "Suscripción", name: "Mensual", price: "19,99 €", unit: "/mes", per: "6,66 € por piso", fit: "Para quien alquila: un inquilino visita de 2 a 4 viviendas.", items: ["Hasta 3 análisis de pisos al mes", "Todo lo del análisis de un piso, en cada uno", "Sin nota simple incluida: añádela cuando la necesites"], cta: ["Crear cuenta gratis", "/login"], hl: true, badge: "Ideal para alquilar" },
  { id: "plus", eyebrow: "Suscripción", name: "Plus", price: "29,99 €", unit: "/mes", per: "Análisis ilimitados", fit: "Para quien compra: un comprador visita de 5 a 10 viviendas.", items: ["Análisis ilimitados", "Todo lo del análisis de un piso, en cada uno", "Sin nota simple incluida: añádela cuando la necesites"], cta: ["Crear cuenta gratis", "/login"], badge: "Ideal para comprar" },
];

const AGENCY = ["Expediente de cada inmueble con alertas de caducidad", "Agentes de IA: anuncios en 3 idiomas, mensajes y contratos de alquiler y arras", "Asistente de IA: dirección, validación catastral y respuestas con fuente", "CRM: contactos y oportunidades, o conexión con tu CRM", "Informes con tu marca y el comentario firmado del agente", "Equipo con roles"];

const B2B: Plan[] = [
  { id: "lite", eyebrow: "Lite", name: "Hasta 10 activos", price: "199 €", unit: "/mes + IVA", per: "19,90 € por activo", fit: "Agencias pequeñas o un equipo que empieza con su cartera exclusiva.", items: ["Hasta 10 inmuebles activos, en venta y alquiler", ...AGENCY], cta: ["Probar 30 días gratis", "/panel/alta"] },
  { id: "growth", eyebrow: "Growth", name: "Hasta 50 activos", price: "499 €", unit: "/mes + IVA", per: "9,98 € por activo", fit: "Agencias con cartera activa y varios agentes.", items: ["Hasta 50 inmuebles activos, en venta y alquiler", ...AGENCY], cta: ["Probar 30 días gratis", "/panel/alta"], hl: true, badge: "Más completo" },
  { id: "plus-b2b", eyebrow: "Plus", name: "Más de 50 activos", price: "A medida", unit: "", fit: "Redes de oficinas, promotoras y gestoras de carteras grandes.", items: ["Más de 50 inmuebles activos, en venta y alquiler", "Todo lo del plan Growth", "Integración con tu CRM y puesta en marcha acompañada"], cta: ["Hablemos", "mailto:contacto@urbalens.com?subject=Plan%20Plus%20para%20agencias"] },
];

const COPY: Record<Tab, {
  pill: [string, string]; title: React.ReactNode; sub: string; note: string;
  addonFor: string; compareEyebrow: string; compareTitle: React.ReactNode; cols: [string, string, string]; rows: [string, string, string, string][]; foot: string;
  faqTitle: React.ReactNode; faq: [string, string][];
  final: { title: React.ReactNode; text: string; cta: [string, string]; alt: [string, string] };
}> = {
  b2c: {
    pill: ["Particulares", "Paga solo por lo que analizas"],
    title: <>Conoce el piso antes de firmar, <em>desde 9,99 €.</em></>,
    sub: "Un comprador visita de 5 a 10 viviendas y un inquilino de 2 a 4 antes de decidirse. Elige el plan según cuántas vas a valorar.",
    note: "Precios con IVA incluido. Crea tu cuenta gratis y prueba con 3 informes completos.",
    addonFor: "Para el piso que vas a firmar.",
    compareEyebrow: "Particulares", compareTitle: <>Qué incluye <em>cada plan.</em></>, cols: ["Un piso", "Mensual", "Plus"],
    rows: [
      ["Pisos analizados", "1", "3 al mes", "Ilimitados"],
      ["Informe completo con fuente en cada dato", "✓", "✓", "✓"],
      ["Coste a 10 años", "✓", "✓", "✓"],
      ["Asistente de IA sobre el piso", "✓", "✓", "✓"],
      ["Lector de actas y documentos con IA", "✓", "✓", "✓"],
      ["PDF y enlace para compartir", "✓", "✓", "✓"],
      ["Nota simple del Registro", "12,99 €", "12,99 €", "12,99 €"],
      ["Precio", "9,99 €", "19,99 €/mes", "29,99 €/mes"],
    ],
    foot: "La nota simple se paga aparte en todos los planes. Datos de visitas: UCI/SIRA (2023), OCU y Culmia.",
    faqTitle: <>Lo que nos preguntan <em>antes de comprar o alquilar.</em></>,
    faq: [
      ["¿Qué diferencia hay entre el análisis y la nota simple?", "El análisis cruza más de 20 fuentes públicas sobre el piso, el edificio y el barrio. La nota simple es un documento del Registro de la Propiedad con el titular, las cargas y las hipotecas. Solo hace falta para los pisos que de verdad vas a comprar o alquilar, por eso va aparte."],
      ["¿Cómo funciona la cuenta de prueba?", "Es gratuita e incluye 3 informes completos. Sin cuenta puedes ver la vista previa de cualquier piso: el semáforo y lo más importante."],
      ["¿Puedo compartir el informe?", "Sí. Una vez generado lo puedes descargar en PDF y compartir el enlace con quien quieras: tu pareja, tu familia o tu banco."],
      ["¿Qué incluye la nota simple de 12,99 €?", "La pedimos al Registro de la Propiedad, la leemos con IA y la cruzamos con el informe del piso: titularidad, cargas, hipotecas y superficie. Es un pago único por nota, también si tienes una suscripción."],
      ["¿Funciona fuera de Barcelona?", "Por ahora solo en Barcelona ciudad, donde hemos conectado todas las fuentes municipales."],
      ["¿Sustituye a un abogado o a un tasador?", "No. Urbalens ordena y explica información pública para que decidas mejor y sepas qué preguntar. No es asesoramiento jurídico ni una tasación oficial."],
    ],
    final: { title: <>Antes de firmar, <br />conoce el piso.</>, text: "Escribe la dirección y en segundos tendrás lo que dicen las fuentes oficiales.", cta: ["Analizar un piso", "/particulares#informe"], alt: ["Explorar barrios", "/explorar"] },
  },
  b2b: {
    pill: ["Inmobiliarias", "Pagas por inmueble activo"],
    title: <>Tu cartera, en manos de agentes de IA, <em>desde 199 €/mes.</em></>,
    sub: "Expedientes, anuncios, contratos y CRM en todos los planes. Los agentes de IA preparan el trabajo de cada inmueble; tu equipo aporta lo que falta, revisa y aprueba.",
    note: "Precios sin IVA. Activos = inmuebles en cartera, en venta o en alquiler. Empieza con 30 días de prueba gratis, hasta 10 activos.",
    addonFor: "Para cada expediente que lo necesite, sin ir al Registro.",
    compareEyebrow: "Inmobiliarias", compareTitle: <>Todo incluido, <em>en todos los planes.</em></>, cols: ["Lite", "Growth", "Plus"],
    rows: [
      ["Inmuebles activos", "Hasta 10", "Hasta 50", "Más de 50"],
      ["Expediente, documentos y alertas de caducidad", "✓", "✓", "✓"],
      ["Agente de anuncios (castellano, catalán e inglés)", "✓", "✓", "✓"],
      ["Agente de contratos: alquiler y arras con validación", "✓", "✓", "✓"],
      ["Asistente de IA y borradores de respuesta", "✓", "✓", "✓"],
      ["CRM: contactos y oportunidades", "✓", "✓", "✓"],
      ["Conexión con tu CRM (CSV, feed XML y API)", "✓", "✓", "✓"],
      ["Informes con tu marca", "✓", "✓", "✓"],
      ["Puesta en marcha acompañada", "—", "—", "✓"],
      ["Precio", "199 €/mes", "499 €/mes", "A medida"],
    ],
    foot: "Precios sin IVA. La nota simple se paga aparte.",
    faqTitle: <>Lo que nos preguntan <em>las agencias.</em></>,
    faq: [
      ["¿Qué es un activo?", "Cada inmueble que tienes en cartera en Urbalens, en venta o en alquiler, con su expediente, sus alertas y su informe. Cuando un inmueble se vende o se alquila y lo das de baja, deja de contar."],
      ["¿Cómo funciona la prueba de 30 días?", "Das de alta la agencia y trabajas con hasta 10 inmuebles con todas las funciones. Al terminar, el panel queda en solo lectura hasta que eliges un plan; no pierdes nada."],
      ["¿Tengo que dejar mi CRM?", "No. Puedes usar el CRM de Urbalens o conectar el tuyo: importación por CSV, feed XML de portales (Inmovilla, Witei, Mobilia…) y API."],
      ["¿Quién responde de lo que redacta la IA?", "Tu agencia. Los agentes de IA preparan anuncios, mensajes y contratos con datos verificados y comprobaciones automáticas, pero nada se usa sin que una persona de tu equipo lo revise y lo apruebe, y queda registrado. Urbalens no presta asesoramiento jurídico."],
      ["¿Qué pasa con los datos de mis clientes?", "Tu agencia es la responsable y Urbalens el encargado del tratamiento, según el contrato de encargo que aceptas al darte de alta. Puedes exportar o suprimir los datos de cualquier contacto."],
      ["¿Puedo cambiar de plan?", "Sí, cuando quieras, según crezca o se reduzca tu cartera."],
    ],
    final: { title: <>Deja el papeleo <br />a tus agentes de IA.</>, text: "30 días de prueba gratis, hasta 10 inmuebles. Importa tu cartera y en minutos tendrás cada expediente en marcha.", cta: ["Probar 30 días gratis", "/panel/alta"], alt: ["Ver la plataforma", "/"] },
  },
};

function Card({ p, i }: { p: Plan; i: number }) {
  const external = p.cta[1].startsWith("mailto:");
  return (
    <div className={`card pr-card${p.hl ? " hl" : ""}`} style={{ "--i": i } as React.CSSProperties}>
      {p.badge && <span className="pr-badge">{p.badge}</span>}
      <div className="eyebrow">{p.eyebrow}</div>
      <h3>{p.name}</h3>
      <div className="pr-price"><b>{p.price}</b>{p.unit && <span>{p.unit}</span>}</div>
      <div className="pr-per">{p.per ?? " "}</div>
      <p className="pr-fit">{p.fit}</p>
      <ul>{p.items.map((x) => <li key={x}>{x}</li>)}</ul>
      {external ? <a className={`btn ${p.hl ? "acc" : "ghost"}`} href={p.cta[1]}>{p.cta[0]}</a> : <Link className={`btn ${p.hl ? "acc" : "ghost"}`} href={p.cta[1]}>{p.cta[0]}</Link>}
    </div>
  );
}

export function PricingPage() {
  const [tab, setTab] = useState<Tab>("b2c");
  useEffect(() => {
    const sync = () => setTab(location.hash === "#agencias" ? "b2b" : "b2c");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const pick = (t: Tab) => { setTab(t); history.replaceState(null, "", t === "b2b" ? "#agencias" : location.pathname); };
  const c = COPY[tab];
  const plans = tab === "b2c" ? B2C : B2B;

  return (
    <div className="wrap">
      <section className="pr-hero">
        <div className="pr-switch" role="tablist" aria-label="Tipo de cliente">
          <button type="button" role="tab" aria-selected={tab === "b2c"} onClick={() => pick("b2c")}>Particulares</button>
          <button type="button" role="tab" aria-selected={tab === "b2b"} onClick={() => pick("b2b")}>Inmobiliarias</button>
          <i className={tab === "b2b" ? "r" : ""} aria-hidden="true" />
        </div>
        <div className="pr-swap" key={tab}>
          <span className="lp-pill"><b>{c.pill[0]}</b>{c.pill[1]}</span>
          <h1>{c.title}</h1>
          <p className="sub">{c.sub}</p>
          {tab === "b2c" ? (
            <div className="pr-free"><span>Gratis, sin registro:</span><Link href="/explorar">Encuentra tu zona</Link><Link href="/alquiler">¿Es legal este alquiler?</Link></div>
          ) : (
            <div className="lp-trust pr-trust"><span>Sin cambiar de CRM</span><span>Tú validas lo que genera la IA</span><span>Datos oficiales con fuente</span></div>
          )}
          <p className="pr-vat">{c.note}</p>
        </div>
      </section>

      <div className="pr-grid" role="tabpanel" key={`g-${tab}`}>{plans.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div>

      <div className="pr-swap" key={`b-${tab}`}>
        <section className="pr-addon">
          <div className="pr-addon-ic" aria-hidden="true">📄</div>
          <div>
            <div className="eyebrow">Complemento · pago único</div>
            <h2>Nota simple del Registro <span className="chip">Próximamente</span></h2>
            <p>La pedimos por ti, la leemos con IA y la cruzamos con el informe: titularidad, cargas, hipotecas y superficie. {c.addonFor}</p>
          </div>
          <div className="pr-addon-price"><b>12,99 €</b><span>por nota · IVA incluido</span></div>
        </section>

        <section className="lp-sec">
          <div className="lp-sec-head"><div className="eyebrow">{c.compareEyebrow}</div><h2>{c.compareTitle}</h2></div>
          <div className="pr-table-wrap">
            <table className="pr-table">
              <thead><tr><th scope="col"><span className="sr">Característica</span></th>{c.cols.map((h, i) => <th key={h} scope="col" className={i === 1 ? "hl" : undefined}>{h}</th>)}</tr></thead>
              <tbody>{c.rows.map(([k, ...v]) => <tr key={k}><th scope="row">{k}</th>{v.map((x, i) => <td key={i} className={i === 1 ? "hl" : undefined}>{x}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="muted pr-foot">{c.foot}</p>
        </section>

        <section className="lp-sec" id="preguntas">
          <div className="lp-sec-head"><div className="eyebrow">Preguntas frecuentes</div><h2>{c.faqTitle}</h2></div>
          <div className="lp-faq">{c.faq.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        <section className="lp-final">
          <h2>{c.final.title}</h2>
          <p>{c.final.text}</p>
          <div className="row"><Link className="btn" href={c.final.cta[1]}>{c.final.cta[0]}</Link><Link className="btn ghost" href={c.final.alt[1]}>{c.final.alt[0]}</Link></div>
        </section>
      </div>
    </div>
  );
}

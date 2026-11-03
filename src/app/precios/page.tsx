import type { Metadata } from "next";
import Link from "next/link";
import { RevealObserver } from "@/components/landing/Motion";
import { PricingTables } from "@/components/landing/Pricing";

export const metadata: Metadata = {
  title: "Precios",
  description: "Análisis de un piso por 9,99 €, suscripciones desde 19,99 €/mes y planes para inmobiliarias desde 199 €/mes.",
};

const d = (s: number) => ({ "--d": `${s}s` }) as React.CSSProperties;

const COMPARE: [string, string, string, string][] = [
  ["Pisos analizados", "1", "3 al mes", "Ilimitados*"],
  ["Informe completo con fuente en cada dato", "✓", "✓", "✓"],
  ["Coste a 10 años", "✓", "✓", "✓"],
  ["Lector de actas y documentos con IA", "✓", "✓", "✓"],
  ["Preguntas para la visita", "✓", "✓", "✓"],
  ["Nota simple del Registro", "12,99 €", "12,99 €", "12,99 €"],
  ["Precio", "9,99 €", "19,99 €/mes", "29,99 €/mes"],
];

const FAQ = [
  ["¿Qué diferencia hay entre el análisis y la nota simple?", "El análisis cruza más de 20 fuentes públicas sobre el piso, el edificio y el barrio. La nota simple es un documento del Registro de la Propiedad con el titular, las cargas y las hipotecas. Solo hace falta para los pisos que de verdad vas a comprar o alquilar, por eso va aparte."],
  ["¿Qué incluye la nota simple de 12,99 €?", "La pedimos al Registro de la Propiedad, la leemos con IA y la cruzamos con el informe del piso: titularidad, cargas, hipotecas y superficie. Es un pago único por nota, también si tienes una suscripción."],
  ["¿Qué significa «uso razonable» en el plan Plus?", "Puedes analizar todos los pisos que estés valorando para vivir. No está pensado para uso profesional ni para analizar carteras: para eso están los planes de inmobiliarias."],
  ["¿Los precios llevan IVA?", "Los de particulares, sí: el precio que ves es el que pagas. Los de inmobiliarias se muestran sin IVA."],
  ["¿Qué es un activo en los planes de inmobiliarias?", "Cada inmueble que tienes en cartera en Urbalens, en venta o en alquiler, con su expediente, sus alertas y su informe. Cuando un inmueble se vende o se alquila y lo das de baja, deja de contar."],
  ["¿Funciona fuera de Barcelona?", "Por ahora solo en Barcelona ciudad, donde hemos conectado todas las fuentes municipales."],
  ["¿Sustituye a un abogado o a un tasador?", "No. Urbalens ordena y explica información pública para que decidas mejor y sepas qué preguntar. No es asesoramiento jurídico ni una tasación oficial."],
];

export default function PricingPage() {
  return (
    <>
      <RevealObserver />
      <div className="wrap">
        <section className="pr-hero">
          <span className="lp-pill" data-reveal><b>Precios</b>Paga solo por lo que analizas</span>
          <h1 data-reveal style={d(0.08)}>Conoce el piso antes de firmar, <em>desde 9,99 €.</em></h1>
          <p className="sub" data-reveal style={d(0.16)}>Un comprador visita de 5 a 10 viviendas y un inquilino de 2 a 4 antes de decidirse. Elige el plan según cuántas vas a valorar.</p>
          <div className="pr-free" data-reveal style={d(0.22)}>
            <span>Gratis, sin registro:</span>
            <Link href="/explorar">Encuentra tu zona</Link>
            <Link href="/alquiler">¿Es legal este alquiler?</Link>
          </div>
        </section>

        <section data-reveal style={d(0.26)}><PricingTables /></section>

        {/* Nota simple: add-on */}
        <section className="pr-addon" data-reveal>
          <div className="pr-addon-ic" aria-hidden="true">📄</div>
          <div>
            <div className="eyebrow">Complemento · pago único</div>
            <h2>Nota simple del Registro <span className="chip">Próximamente</span></h2>
            <p>La pedimos por ti, la leemos con IA y la cruzamos con el informe: titularidad, cargas, hipotecas y superficie. Para el piso que vas a firmar.</p>
          </div>
          <div className="pr-addon-price"><b>12,99 €</b><span>por nota · IVA incluido</span></div>
        </section>

        {/* Comparativa particulares */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal><div className="eyebrow">Particulares</div><h2>Qué incluye <em>cada plan.</em></h2></div>
          <div className="pr-table-wrap" data-reveal>
            <table className="pr-table">
              <thead><tr><th scope="col"><span className="sr">Característica</span></th><th scope="col">Un piso</th><th scope="col" className="hl">Mensual</th><th scope="col">Plus</th></tr></thead>
              <tbody>{COMPARE.map(([k, ...v]) => <tr key={k}><th scope="row">{k}</th>{v.map((x, i) => <td key={i} className={i === 1 ? "hl" : undefined}>{x}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="muted pr-foot" data-reveal>* Con uso razonable para particulares. La nota simple se paga aparte en todos los planes. Datos de visitas: UCI/SIRA (2023), OCU y Culmia.</p>
        </section>

        <section className="lp-sec" id="preguntas">
          <div className="lp-sec-head" data-reveal><div className="eyebrow">Preguntas frecuentes</div><h2>Lo que nos preguntan <em>sobre los precios.</em></h2></div>
          <div className="lp-faq">{FAQ.map(([q, a], i) => <details key={q} open={i === 0} data-reveal><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        <section className="lp-final" data-reveal>
          <h2>Antes de firmar, <br />conoce el piso.</h2>
          <p>Escribe la dirección y en segundos tendrás lo que dicen las fuentes oficiales.</p>
          <div className="row"><Link className="btn" href="/#informe">Analizar un piso</Link><Link className="btn ghost" href="/precios#agencias">Planes para inmobiliarias</Link></div>
        </section>
      </div>
    </>
  );
}

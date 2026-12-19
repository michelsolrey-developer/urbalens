"use client";
import Link from "@/i18n/Link";
import { useEffect, useState } from "react";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/core";

/*
 * Página de precios con dos canales: particulares (IVA incluido) e inmobiliarias (sin IVA).
 * Todo el contenido cambia con la pestaña; «#agencias» en la URL abre directamente el de inmobiliarias.
 */

type Tab = "b2c" | "b2b";
type Plan = { id: string; eyebrow: string; name: string; price: string; unit: string; per?: string; fit: string; items: string[]; cta: [string, string]; hl?: boolean; badge?: string };

const copy = (t: T) => {
  const REPORT = [t("Informe completo del piso con la fuente de cada dato", "Full report on the flat with the source of every figure"), t("Edificio, ITE, certificado energético y pisos turísticos", "Building, inspection, energy certificate and tourist flats"), t("Riesgos, urbanismo, ruido, aire y lo que va a cambiar alrededor", "Hazards, zoning, noise, air and what will change nearby"), t("Coste real de vivir ahí durante 10 años", "The real cost of living there for 10 years"), t("Asistente de IA para preguntar sobre el piso", "AI assistant to ask about the flat"), t("Descarga en PDF y enlace para compartir", "PDF download and shareable link")];
  const noNote = t("Sin nota simple incluida: añádela cuando la necesites", "Land registry extract not included: add it when you need it");
  const B2C: Plan[] = [
    { id: "piso", eyebrow: t("Pago único", "One-off payment"), name: t("Análisis de un piso", "Single flat analysis"), price: t("9,99 €", "€9.99"), unit: t("por piso", "per flat"), fit: t("Ya tienes un piso en mente. El 27 % de los compradores decide tras una sola visita.", "You already have a flat in mind. 27% of buyers decide after a single viewing."), items: REPORT, cta: [t("Analizar un piso", "Analyse a flat"), "/#informe"] },
    { id: "mensual", eyebrow: t("Suscripción", "Subscription"), name: t("Mensual", "Monthly"), price: t("19,99 €", "€19.99"), unit: t("/mes", "/month"), per: t("6,66 € por piso", "€6.66 per flat"), fit: t("Para quien alquila: un inquilino visita de 2 a 4 viviendas.", "For renters: a tenant views 2 to 4 homes."), items: [t("Hasta 3 análisis de pisos al mes", "Up to 3 flat analyses a month"), t("Todo lo del análisis de un piso, en cada uno", "Everything in the single analysis, for each one"), noNote], cta: [t("Crear cuenta gratis", "Create a free account"), "/login"], hl: true, badge: t("Ideal para alquilar", "Best for renting") },
    { id: "plus", eyebrow: t("Suscripción", "Subscription"), name: "Plus", price: t("29,99 €", "€29.99"), unit: t("/mes", "/month"), per: t("Análisis ilimitados", "Unlimited analyses"), fit: t("Para quien compra: un comprador visita de 5 a 10 viviendas.", "For buyers: a buyer views 5 to 10 homes."), items: [t("Análisis ilimitados", "Unlimited analyses"), t("Todo lo del análisis de un piso, en cada uno", "Everything in the single analysis, for each one"), noNote], cta: [t("Crear cuenta gratis", "Create a free account"), "/login"], badge: t("Ideal para comprar", "Best for buying") },
  ];
  const AGENCY = [t("Expediente de cada inmueble con alertas de caducidad", "A file for every property with expiry alerts"), t("Agentes de IA: anuncios en 3 idiomas, mensajes y contratos de alquiler y arras", "AI agents: listings in 3 languages, messages, and rental and deposit contracts"), t("Asistente de IA: dirección, validación catastral y respuestas con fuente", "AI assistant: address, cadastral check and sourced answers"), t("CRM: contactos y oportunidades, o conexión con tu CRM", "CRM: contacts and opportunities, or connect your own CRM"), t("Informes con tu marca y el comentario firmado del agente", "Branded reports with the agent's signed comment"), t("Equipo con roles", "Team with roles")];
  const B2B: Plan[] = [
    { id: "lite", eyebrow: "Lite", name: t("Hasta 10 activos", "Up to 10 properties"), price: t("199 €", "€199"), unit: t("/mes + IVA", "/month + VAT"), per: t("19,90 € por activo", "€19.90 per property"), fit: t("Agencias pequeñas o un equipo que empieza con su cartera exclusiva.", "Small agencies, or a team starting with its exclusive listings."), items: [t("Hasta 10 inmuebles activos, en venta y alquiler", "Up to 10 active properties, for sale and rent"), ...AGENCY], cta: [t("Probar 30 días gratis", "Try it free for 30 days"), "/panel/alta"] },
    { id: "growth", eyebrow: "Growth", name: t("Hasta 50 activos", "Up to 50 properties"), price: t("499 €", "€499"), unit: t("/mes + IVA", "/month + VAT"), per: t("9,98 € por activo", "€9.98 per property"), fit: t("Agencias con cartera activa y varios agentes.", "Agencies with an active portfolio and several agents."), items: [t("Hasta 50 inmuebles activos, en venta y alquiler", "Up to 50 active properties, for sale and rent"), ...AGENCY], cta: [t("Probar 30 días gratis", "Try it free for 30 days"), "/panel/alta"], hl: true, badge: t("Más completo", "Most complete") },
    { id: "plus-b2b", eyebrow: "Plus", name: t("Más de 50 activos", "More than 50 properties"), price: t("A medida", "Custom"), unit: "", fit: t("Redes de oficinas, promotoras y gestoras de carteras grandes.", "Office networks, developers and large portfolio managers."), items: [t("Más de 50 inmuebles activos, en venta y alquiler", "More than 50 active properties, for sale and rent"), t("Todo lo del plan Growth", "Everything in Growth"), t("Integración con tu CRM y puesta en marcha acompañada", "CRM integration and assisted onboarding")], cta: [t("Hablemos", "Let's talk"), "mailto:contacto@urbalens.com?subject=Plan%20Plus%20para%20agencias"] },
  ];
  const COPY: Record<Tab, {
    pill: [string, string]; title: React.ReactNode; sub: string; note: string;
    addonFor: string; compareEyebrow: string; compareTitle: React.ReactNode; cols: [string, string, string]; rows: [string, string, string, string][]; foot: string;
    faqTitle: React.ReactNode; faq: [string, string][];
    final: { title: React.ReactNode; text: string; cta: [string, string]; alt: [string, string] };
  }> = {
    b2c: {
      pill: [t("Particulares", "Individuals"), t("Paga solo por lo que analizas", "Only pay for what you analyse")],
      title: <>{t("Conoce el piso antes de firmar,", "Know the flat before you sign,")} <em>{t("desde 9,99 €.", "from €9.99.")}</em></>,
      sub: t("Un comprador visita de 5 a 10 viviendas y un inquilino de 2 a 4 antes de decidirse. Elige el plan según cuántas vas a valorar.", "A buyer views 5 to 10 homes and a tenant 2 to 4 before deciding. Choose the plan for how many you'll assess."),
      note: t("Precios con IVA incluido. Crea tu cuenta gratis y prueba con 3 informes completos.", "Prices include VAT. Create a free account and try it with 3 full reports."),
      addonFor: t("Para el piso que vas a firmar.", "For the flat you're about to sign for."),
      compareEyebrow: t("Particulares", "Individuals"), compareTitle: <>{t("Qué incluye", "What each plan")} <em>{t("cada plan.", "includes.")}</em></>, cols: [t("Un piso", "One flat"), t("Mensual", "Monthly"), "Plus"],
      rows: [
        [t("Pisos analizados", "Flats analysed"), "1", t("3 al mes", "3 a month"), t("Ilimitados", "Unlimited")],
        [t("Informe completo con fuente en cada dato", "Full report with a source for every figure"), "✓", "✓", "✓"],
        [t("Coste a 10 años", "10-year cost"), "✓", "✓", "✓"],
        [t("Asistente de IA sobre el piso", "AI assistant about the flat"), "✓", "✓", "✓"],
        [t("Lector de actas y documentos con IA", "AI minutes and document reader"), "✓", "✓", "✓"],
        [t("PDF y enlace para compartir", "PDF and shareable link"), "✓", "✓", "✓"],
        [t("Nota simple del Registro", "Land registry extract"), t("12,99 €", "€12.99"), t("12,99 €", "€12.99"), t("12,99 €", "€12.99")],
        [t("Precio", "Price"), t("9,99 €", "€9.99"), t("19,99 €/mes", "€19.99/month"), t("29,99 €/mes", "€29.99/month")],
      ],
      foot: t("La nota simple se paga aparte en todos los planes. Datos de visitas: UCI/SIRA (2023), OCU y Culmia.", "The land registry extract is paid separately on every plan. Viewing data: UCI/SIRA (2023), OCU and Culmia."),
      faqTitle: <>{t("Lo que nos preguntan", "What people ask")} <em>{t("antes de comprar o alquilar.", "before buying or renting.")}</em></>,
      faq: [
        [t("¿Qué diferencia hay entre el análisis y la nota simple?", "What's the difference between the analysis and the land registry extract?"), t("El análisis cruza más de 20 fuentes públicas sobre el piso, el edificio y el barrio. La nota simple es un documento del Registro de la Propiedad con el titular, las cargas y las hipotecas. Solo hace falta para los pisos que de verdad vas a comprar o alquilar, por eso va aparte.", "The analysis cross-checks more than 20 public sources on the flat, the building and the neighbourhood. The extract (nota simple) is a Land Registry document showing the owner, charges and mortgages. You only need it for the flats you are really going to buy or rent, which is why it is separate.")],
        [t("¿Cómo funciona la cuenta de prueba?", "How does the trial account work?"), t("Es gratuita e incluye 3 informes completos. Sin cuenta puedes ver la vista previa de cualquier piso: el veredicto y por qué. Después, 9,99 € por piso o una suscripción.", "It's free and includes 3 full reports. Without an account you can see a preview of any flat: the verdict and why. After that, €9.99 per flat or a subscription.")],
        [t("¿Puedo compartir el informe?", "Can I share the report?"), t("Sí. Una vez generado lo puedes descargar en PDF y compartir el enlace con quien quieras: tu pareja, tu familia o tu banco.", "Yes. Once it's ready you can download it as a PDF and share the link with anyone: your partner, your family or your bank.")],
        [t("¿Qué incluye la nota simple de 12,99 €?", "What does the €12.99 land registry extract include?"), t("La pedimos al Registro de la Propiedad, la leemos con IA y la cruzamos con el informe del piso: titularidad, cargas, hipotecas y superficie. Es un pago único por nota, también si tienes una suscripción.", "We order it from the Land Registry, read it with AI and cross-check it with the flat's report: ownership, charges, mortgages and floor area. It's a one-off payment per extract, even with a subscription.")],
        [t("¿Funciona fuera de Barcelona?", "Does it work outside Barcelona?"), t("Sí, con distinta profundidad. En Barcelona ciudad hemos conectado todas las fuentes municipales y autonómicas; en el resto de España, el informe usa las fuentes estatales y te dice qué datos no tenemos en esa zona.", "Yes, at different depths. In the city of Barcelona we have connected every municipal and regional source; across the rest of Spain the report uses national sources and tells you which data we don't have for that area.")],
        [t("¿Sustituye a un abogado o a un tasador?", "Does it replace a lawyer or a valuer?"), t("No. Urbalens ordena y explica información pública para que decidas mejor y sepas qué preguntar. No es asesoramiento jurídico ni una tasación oficial.", "No. Urbalens organises and explains public information so you can decide better and know what to ask. It is not legal advice or an official valuation.")],
      ],
      final: { title: <>{t("Antes de firmar,", "Before you sign,")} <br />{t("conoce el piso.", "know the flat.")}</>, text: t("Escribe la dirección y en segundos tendrás lo que dicen las fuentes oficiales.", "Enter the address and within seconds you'll have what the official sources say."), cta: [t("Analizar un piso", "Analyse a flat"), "/#informe"], alt: [t("Explorar barrios", "Explore neighbourhoods"), "/explorar"] },
    },
    b2b: {
      pill: [t("Inmobiliarias", "Agencies"), t("Pagas por inmueble activo", "Pay per active property")],
      title: <>{t("Tu cartera, en manos de agentes de IA,", "Your portfolio, handled by AI agents,")} <em>{t("desde 199 €/mes.", "from €199/month.")}</em></>,
      sub: t("Expedientes, anuncios, contratos y CRM en todos los planes. Los agentes de IA preparan el trabajo de cada inmueble; tu equipo aporta lo que falta, revisa y aprueba.", "Files, listings, contracts and CRM on every plan. The AI agents prepare the work on each property; your team fills the gaps, reviews and approves."),
      note: t("Precios sin IVA. Activos = inmuebles en cartera, en venta o en alquiler. Empieza con 30 días de prueba gratis, hasta 10 activos.", "Prices exclude VAT. Active properties = properties in your portfolio, for sale or for rent. Start with a 30-day free trial, up to 10 properties."),
      addonFor: t("Para cada expediente que lo necesite, sin ir al Registro.", "For every file that needs one, without going to the Registry."),
      compareEyebrow: t("Inmobiliarias", "Agencies"), compareTitle: <>{t("Todo incluido,", "Everything included,")} <em>{t("en todos los planes.", "on every plan.")}</em></>, cols: ["Lite", "Growth", "Plus"],
      rows: [
        [t("Inmuebles activos", "Active properties"), t("Hasta 10", "Up to 10"), t("Hasta 50", "Up to 50"), t("Más de 50", "More than 50")],
        [t("Expediente, documentos y alertas de caducidad", "Files, documents and expiry alerts"), "✓", "✓", "✓"],
        [t("Agente de anuncios (castellano, catalán e inglés)", "Listings agent (Spanish, Catalan and English)"), "✓", "✓", "✓"],
        [t("Agente de contratos: alquiler y arras con validación", "Contracts agent: rental and deposit contracts with review"), "✓", "✓", "✓"],
        [t("Asistente de IA y borradores de respuesta", "AI assistant and reply drafts"), "✓", "✓", "✓"],
        [t("CRM: contactos y oportunidades", "CRM: contacts and opportunities"), "✓", "✓", "✓"],
        [t("Conexión con tu CRM (CSV, feed XML y API)", "Connect your CRM (CSV, XML feed and API)"), "✓", "✓", "✓"],
        [t("Informes con tu marca", "Branded reports"), "✓", "✓", "✓"],
        [t("Puesta en marcha acompañada", "Assisted onboarding"), "—", "—", "✓"],
        [t("Precio", "Price"), t("199 €/mes", "€199/month"), t("499 €/mes", "€499/month"), t("A medida", "Custom")],
      ],
      foot: t("Precios sin IVA. La nota simple se paga aparte.", "Prices exclude VAT. Land registry extracts are paid separately."),
      faqTitle: <>{t("Lo que nos preguntan", "What agencies")} <em>{t("las agencias.", "ask us.")}</em></>,
      faq: [
        [t("¿Qué es un activo?", "What is an active property?"), t("Cada inmueble que tienes en cartera en Urbalens, en venta o en alquiler, con su expediente, sus alertas y su informe. Cuando un inmueble se vende o se alquila y lo das de baja, deja de contar.", "Each property in your Urbalens portfolio, for sale or for rent, with its file, alerts and report. Once a property is sold or let and you remove it, it stops counting.")],
        [t("¿Cómo funciona la prueba de 30 días?", "How does the 30-day trial work?"), t("Das de alta la agencia y trabajas con hasta 10 inmuebles con todas las funciones. Al terminar, el panel queda en solo lectura hasta que eliges un plan; no pierdes nada.", "You register your agency and work with up to 10 properties with every feature. When it ends, the dashboard becomes read-only until you choose a plan; you lose nothing.")],
        [t("¿Tengo que dejar mi CRM?", "Do I have to leave my CRM?"), t("No. Puedes usar el CRM de Urbalens o conectar el tuyo: importación por CSV, feed XML de portales (Inmovilla, Witei, Mobilia…) y API.", "No. You can use the Urbalens CRM or connect yours: CSV import, portal XML feed (Inmovilla, Witei, Mobilia…) and API.")],
        [t("¿Quién responde de lo que redacta la IA?", "Who is responsible for what the AI writes?"), t("Tu agencia. Los agentes de IA preparan anuncios, mensajes y contratos con datos verificados y comprobaciones automáticas, pero nada se usa sin que una persona de tu equipo lo revise y lo apruebe, y queda registrado. Urbalens no presta asesoramiento jurídico.", "Your agency. The AI agents prepare listings, messages and contracts with verified data and automatic checks, but nothing is used until someone on your team reviews and approves it, and it is logged. Urbalens does not provide legal advice.")],
        [t("¿Qué pasa con los datos de mis clientes?", "What happens to my clients' data?"), t("Tu agencia es la responsable y Urbalens el encargado del tratamiento, según el contrato de encargo que aceptas al darte de alta. Puedes exportar o suprimir los datos de cualquier contacto.", "Your agency is the controller and Urbalens the processor, under the data processing agreement you accept when you sign up. You can export or delete any contact's data.")],
        [t("¿Puedo cambiar de plan?", "Can I change plan?"), t("Sí, cuando quieras, según crezca o se reduzca tu cartera.", "Yes, whenever you like, as your portfolio grows or shrinks.")],
      ],
      final: { title: <>{t("Deja el papeleo", "Leave the paperwork")} <br />{t("a tus agentes de IA.", "to your AI agents.")}</>, text: t("30 días de prueba gratis, hasta 10 inmuebles. Importa tu cartera y en minutos tendrás cada expediente en marcha.", "30-day free trial, up to 10 properties. Import your portfolio and within minutes every file will be under way."), cta: [t("Probar 30 días gratis", "Try it free for 30 days"), "/panel/alta"], alt: [t("Ver la plataforma", "See the platform"), "/"] },
    },
  };
  return { B2C, B2B, COPY };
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
  const t = useT();
  const { B2C, B2B, COPY } = copy(t);
  const [tab, setTab] = useState<Tab>("b2c");
  useEffect(() => {
    const sync = () => setTab(location.hash === "#agencias" ? "b2b" : "b2c");
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const pick = (x: Tab) => { setTab(x); history.replaceState(null, "", x === "b2b" ? "#agencias" : location.pathname); };
  const c = COPY[tab];
  const plans = tab === "b2c" ? B2C : B2B;

  return (
    <div className="wrap">
      <section className="pr-hero">
        <div className="pr-switch" role="tablist" aria-label={t("Tipo de cliente", "Customer type")}>
          <button type="button" role="tab" aria-selected={tab === "b2c"} onClick={() => pick("b2c")}>{t("Particulares", "Individuals")}</button>
          <button type="button" role="tab" aria-selected={tab === "b2b"} onClick={() => pick("b2b")}>{t("Inmobiliarias", "Agencies")}</button>
          <i className={tab === "b2b" ? "r" : ""} aria-hidden="true" />
        </div>
        <div className="pr-swap" key={tab}>
          <span className="lp-pill"><b>{c.pill[0]}</b>{c.pill[1]}</span>
          <h1>{c.title}</h1>
          <p className="sub">{c.sub}</p>
          {tab === "b2c" ? (
            <div className="pr-free"><span>{t("Gratis, sin registro:", "Free, no sign-up:")}</span><Link href="/explorar">{t("Encuentra tu zona", "Find your area")}</Link><Link href="/alquiler">{t("¿Es legal este alquiler?", "Is this rent legal?")}</Link></div>
          ) : (
            <div className="lp-trust pr-trust"><span>{t("Sin cambiar de CRM", "Keep your CRM")}</span><span>{t("Tú validas lo que genera la IA", "You approve what the AI produces")}</span><span>{t("Datos oficiales con fuente", "Official data with sources")}</span></div>
          )}
          <p className="pr-vat">{c.note}</p>
        </div>
      </section>

      <div className="pr-grid" role="tabpanel" key={`g-${tab}`}>{plans.map((p, i) => <Card key={p.id} p={p} i={i} />)}</div>

      <div className="pr-swap" key={`b-${tab}`}>
        <section className="pr-addon">
          <div className="pr-addon-ic" aria-hidden="true">📄</div>
          <div>
            <div className="eyebrow">{t("Complemento · pago único", "Add-on · one-off payment")}</div>
            <h2>{t("Nota simple del Registro", "Land registry extract")} <span className="chip">{t("Próximamente", "Coming soon")}</span></h2>
            <p>{t("La pedimos por ti, la leemos con IA y la cruzamos con el informe: titularidad, cargas, hipotecas y superficie.", "We order it for you, read it with AI and cross-check it with the report: ownership, charges, mortgages and floor area.")} {c.addonFor}</p>
          </div>
          <div className="pr-addon-price"><b>{t("12,99 €", "€12.99")}</b><span>{t("por nota · IVA incluido", "per extract · VAT included")}</span></div>
        </section>

        <section className="lp-sec">
          <div className="lp-sec-head"><div className="eyebrow">{c.compareEyebrow}</div><h2>{c.compareTitle}</h2></div>
          <div className="pr-table-wrap" tabIndex={0} role="region" aria-label={t("Comparativa de planes", "Plan comparison")}>
            <table className="pr-table">
              <thead><tr><th scope="col"><span className="sr">{t("Característica", "Feature")}</span></th>{c.cols.map((h, i) => <th key={h} scope="col" className={i === 1 ? "hl" : undefined}>{h}</th>)}</tr></thead>
              <tbody>{c.rows.map(([k, ...v]) => <tr key={k}><th scope="row">{k}</th>{v.map((x, i) => <td key={i} className={i === 1 ? "hl" : undefined}>{x}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <p className="muted pr-foot">{c.foot}</p>
        </section>

        <section className="lp-sec" id="preguntas">
          <div className="lp-sec-head"><div className="eyebrow">{t("Preguntas frecuentes", "FAQ")}</div><h2>{c.faqTitle}</h2></div>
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

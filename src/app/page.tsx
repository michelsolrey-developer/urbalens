import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/i18n/Link";
import { RevealObserver, StickySteps } from "@/components/landing/Motion";
import { AgencyShowcase } from "@/components/landing/Mockups";
import { AgentConsole, CollectMockup, FollowMockup, ListingMockup, PublishMockup } from "@/components/landing/AgentMockups";
import { getLang, getT } from "@/i18n/server";
import type { T } from "@/i18n/core";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: { absolute: en ? "Urbalens · The operating system for your real estate agency" : "Urbalens · El sistema operativo de tu inmobiliaria" },
    description: en
      ? "The operating system for your real estate agency: AI agents that prepare every deal with official data (documents, listings, paperwork and client follow-up). You just review and sign."
      : "El sistema operativo de tu inmobiliaria: agentes de IA que preparan cada operación con datos oficiales (documentación, anuncios, trámites y seguimiento de clientes). Tú solo revisas y firmas.",
    alternates: { canonical: en ? "/en" : "/", languages: { es: "/", en: "/en" } },
  };
}

const d = (s: number) => ({ "--d": `${s}s` }) as React.CSSProperties;

const content = (t: T) => ({
  TASKS: [
    t("Pedir la nota simple", "Order the land registry extract"), t("Buscar la referencia catastral", "Look up the cadastral reference"), t("Comprobar los metros", "Check the floor area"), t("Leer el certificado energético", "Read the energy certificate"), t("Revisar la ITE", "Review the building inspection"),
    t("Redactar el anuncio", "Write the listing"), t("Traducirlo al catalán y al inglés", "Translate it into Catalan and English"), t("Subirlo a Idealista", "Post it on Idealista"), t("Subirlo a Fotocasa", "Post it on Fotocasa"), t("Cambiar el precio en cada portal", "Update the price on every portal"),
    t("Vigilar caducidades", "Track expiry dates"), t("Preparar el dossier para el comprador", "Prepare the buyer's pack"),
  ],
  BEFORE: [
    [t("Recopilar información", "Gather information"), t("Catastro, Registro, certificados y el propietario, uno por uno", "Cadastre, Land Registry, certificates and the owner, one by one")],
    [t("Crear el anuncio", "Create the listing"), t("Redactar, traducir y comprobar cada dato a mano", "Write, translate and check every detail by hand")],
    [t("Publicar", "Publish"), t("La misma ficha copiada en cada portal y cada cambio, otra vez", "The same listing copied to every portal, and every change, all over again")],
    [t("Hacer seguimiento", "Follow up"), t("Hojas de cálculo y recordatorios para que nada caduque", "Spreadsheets and reminders so nothing expires")],
  ],
  AGENTS: [
    ["01", t("Agente de captación", "Sourcing agent"), "ok", t("Con la dirección o la referencia catastral reúne el inmueble: superficie, año, plantas, certificado energético, urbanismo, pisos turísticos y lo que hay en la planta baja. Cruza más de 20 fuentes oficiales.", "From the address or the cadastral reference it assembles the property: floor area, year, storeys, energy certificate, zoning, tourist flats and what is on the ground floor. It cross-checks more than 20 official sources.")],
    ["02", t("Agente documental", "Documents agent"), "ok", t("Lee la nota simple, la cédula, la ITE, el IBI, el certificado de deudas y las actas. Extrae fechas e importes, los cruza con Catastro y no guarda nombres ni DNI.", "It reads the land registry extract, the habitability certificate, the building inspection, property tax, the service charge certificate and meeting minutes. It extracts dates and amounts, checks them against the Cadastre and never stores names or ID numbers.")],
    ["03", t("Agente de anuncios", "Listings agent"), "soon", t("Redacta la descripción en castellano, catalán e inglés a partir de datos verificados, sin inventar metros ni prometer lo que no consta. Tú la revisas y la apruebas.", "It writes the description in Spanish, Catalan and English from verified data, without inventing square metres or promising what is not on record. You review and approve it.")],
    ["04", t("Agente de publicación", "Publishing agent"), "soon", t("Prepara una sola ficha para Idealista, Fotocasa, Habitaclia y otros portales, y mantiene precio, fotos y estado iguales en todos.", "It prepares a single listing for Idealista, Fotocasa, Habitaclia and other portals, and keeps price, photos and status in sync across all of them.")],
    ["05", t("Agente de seguimiento", "Follow-up agent"), "ok", t("Vigila cada expediente: avisa antes de que caduque un documento, señala lo que bloquea la firma y te dice quién ha abierto el informe que enviaste.", "It watches every file: it warns you before a document expires, flags what is blocking the signing and tells you who opened the report you sent.")],
  ] as const,
  PRINCIPLES: [
    [t("Fuente en cada dato", "A source for every figure"), t("Los agentes no inventan: cada cifra enlaza a Catastro, al Ajuntament, a la Generalitat o al documento del que sale.", "The agents do not make things up: every figure links to the Cadastre, the City Council, the Generalitat or the document it comes from.")],
    [t("Tú decides", "You decide"), t("Nada se publica ni se envía sin tu aprobación. Los agentes preparan; tú firmas.", "Nothing is published or sent without your approval. The agents prepare; you sign.")],
    [t("Sin cambiar de CRM", "Keep your CRM"), t("Se conecta a Inmovilla, Witei, Mobilia o a tu hoja de cálculo, por CSV o por API.", "It connects to Inmovilla, Witei, Mobilia or your spreadsheet, by CSV or by API.")],
    [t("Privacidad por diseño", "Privacy by design"), t("De los documentos solo guardamos lo que importa del inmueble, nunca datos personales.", "From documents we only keep what matters about the property, never personal data.")],
  ],
  CRMS: ["Inmovilla", "Witei", "Mobilia", t("Hoja de cálculo", "Spreadsheet"), "API"],
  PORTALS: ["Idealista", "Fotocasa", "Habitaclia", "pisos.com", t("Tu web", "Your website")],
  FAQ: [
    [t("¿Qué significa que Urbalens es una empresa de IA nativa?", "What does it mean that Urbalens is AI-native?"), t("Que el producto está construido alrededor de agentes que hacen el trabajo, no de formularios que rellenas tú. Cada agente se ocupa de una parte del día a día del inmueble y deja el resultado listo para que lo revises.", "The product is built around agents that do the work, not forms that you fill in. Each agent handles part of the day-to-day work on a property and leaves the result ready for you to review.")],
    [t("¿Tengo que dejar mi CRM?", "Do I have to leave my CRM?"), t("No. Urbalens es un complemento: importa la cartera desde el CRM por CSV o se conecta por API, y tu equipo sigue trabajando donde ya trabaja.", "No. Urbalens works alongside it: it imports your portfolio from the CRM by CSV or connects by API, and your team keeps working where it already works.")],
    [t("¿Puede la IA equivocarse en un anuncio?", "Can the AI get a listing wrong?"), t("Por eso el agente de anuncios solo usa datos verificados con su fuente y nunca publica sin tu aprobación. Si un dato no consta, no lo pone.", "That is why the listings agent only uses verified data with its source and never publishes without your approval. If something is not on record, it leaves it out.")],
    [t("¿Qué pasa con los documentos de mis clientes?", "What happens to my clients' documents?"), t("Los agentes extraen fechas, importes y datos del inmueble. No guardamos nombres, DNI ni datos de contacto de las personas que aparecen en ellos.", "The agents extract dates, amounts and property details. We do not store the names, ID numbers or contact details of the people who appear in them.")],
    [t("¿Cuánto cuesta?", "How much does it cost?"), t("Depende de los inmuebles activos en tu cartera, en venta o en alquiler: Lite, hasta 10 activos, por 199 €/mes; Growth, hasta 50 activos, por 499 €/mes; y Plus, para más de 50 activos, con precio a medida. Precios sin IVA. La nota simple del Registro se paga aparte, 12,99 € por nota.", "It depends on the active properties in your portfolio, for sale or for rent: Lite, up to 10 active properties, at €199/month; Growth, up to 50, at €499/month; and Plus, for more than 50, with custom pricing. Prices exclude VAT. Land registry extracts are paid separately, €12.99 each.")],
  ],
});

export default async function Home() {
  const t = await getT();
  const { TASKS, BEFORE, AGENTS, PRINCIPLES, CRMS, PORTALS, FAQ } = content(t);
  return (
    <>
      <RevealObserver />
      {/* Portada: foto a pantalla completa, titular y una sola acción */}
      <section className="lp-cover ag-cover" aria-labelledby="ag-cover-h">
        <Image src="/landing/fachada.jpg" alt="" fill priority sizes="100vw" className="lp-cover-img" />
        <div className="lp-cover-shade" aria-hidden="true" />
        <div className="wrap lp-cover-in">
          <h1 id="ag-cover-h" className="lp-cover-h"><span>{t("El sistema operativo", "The operating system")}</span><span>{t("de tu inmobiliaria.", "for your real estate agency.")}</span></h1>
          <div className="lp-cover-side">
            <p>{t("Agentes de IA que preparan cada operación con datos oficiales: documentación, anuncios, trámites y seguimiento de clientes. Tú solo revisas y firmas.", "AI agents that prepare every deal with official data: documents, listings, paperwork and client follow-up. You just review and sign.")}</p>
            <div className="lp-cover-cta">
              <Link href="/panel/alta" className="lp-cta">{t("Probar 30 días gratis", "Try it free for 30 days")} <span aria-hidden="true">→</span></Link>
              <a href="#agentes" className="lp-cta-ghost">{t("Ver los agentes", "See the agents")}</a>
            </div>
            <span className="lp-cover-badge"><i aria-hidden="true" />{t("IA nativa · Para inmobiliarias", "AI-native · For real estate agencies")}</span>
          </div>
        </div>
        <a href="#plataforma" className="lp-cover-down" aria-label={t("Seguir leyendo", "Keep reading")}><span aria-hidden="true" /></a>
      </section>

      <div className="wrap">
        {/* Lo que antes estaba en la portada */}
        <section className="lp-hero ag-hero" id="plataforma">
          <div>
            <span className="lp-pill" data-reveal><b>{t("IA nativa", "AI-native")}</b>{t("Agentes para inmobiliarias", "Agents for real estate agencies")}</span>
            <h2 className="lp-hero-h" data-reveal style={d(0.08)}>{t("Cada inmueble, trabajado.", "Every property, handled.")} <em>{t("Tú decides.", "You decide.")}</em></h2>
            <p className="sub" data-reveal style={d(0.16)}>{t("Urbalens pone a trabajar agentes de IA en cada inmueble de tu cartera: recopilan la información, crean el anuncio, lo publican en los portales y hacen el seguimiento. Con la fuente de cada dato y sin cambiar de CRM.", "Urbalens puts AI agents to work on every property in your portfolio: they gather the information, create the listing, publish it on the portals and follow up. With the source of every figure and without changing your CRM.")}</p>
            <div className="ag-cta" data-reveal style={d(0.24)}>
              <Link className="btn acc" href="/panel/alta">{t("Probar 30 días gratis", "Try it free for 30 days")}</Link>
              <a className="btn ghost" href="#agentes">{t("Conocer los agentes", "Meet the agents")}</a>
            </div>
            <div className="lp-trust" data-reveal style={d(0.3)}><span>{t("Se conecta a tu CRM", "Connects to your CRM")}</span><span>{t("Tú apruebas antes de publicar", "You approve before anything goes out")}</span><span>{t("30 días de prueba gratis", "30-day free trial")}</span></div>
          </div>
          <div className="lp-hero-art" data-reveal style={d(0.2)}><AgentConsole /></div>
        </section>
      </div>

      {/* Tareas que hacen los agentes */}
      <div className="lp-marquee ag-marquee" aria-label={t("Tareas que hacen los agentes", "Tasks the agents do")}>
        <div className="track">
          {[...TASKS, ...TASKS].map((x, i) => <span key={i} aria-hidden={i >= TASKS.length}><b>✓</b> {x}</span>)}
        </div>
      </div>

      <div className="wrap">
        {/* El problema */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">{t("El día a día de un agente inmobiliario", "A day in the life of an estate agent")}</div>
            <h2>{t("Menos papeleo.", "Less paperwork.")} <em>{t("Más visitas y más firmas.", "More viewings, more signings.")}</em></h2>
            <p>{t("La mayor parte de la jornada se va en tareas que se repiten con cada inmueble. Son justo las que mejor hace un agente de IA.", "Most of the day goes on tasks that repeat with every property. They are exactly what an AI agent does best.")}</p>
          </div>
          <div className="ag-before">
            {BEFORE.map(([title, b], i) => (
              <div key={title} className="card ag-bf" data-reveal style={d(i * 0.08)}>
                <span className="ag-bf-n">0{i + 1}</span>
                <h3>{title}</h3>
                <p className="ag-bf-old">{b}</p>
                <p className="ag-bf-new"><b>{t("Con Urbalens", "With Urbalens")}</b> {t("lo hace un agente y tú lo revisas.", "an agent does it and you review it.")}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Los agentes */}
        <section className="lp-sec" id="agentes">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">{t("Los agentes", "The agents")}</div>
            <h2>{t("Cinco agentes,", "Five agents,")} <em>{t("un expediente siempre al día.", "one file always up to date.")}</em></h2>
            <p>{t("Cada agente se ocupa de una parte del trabajo y le pasa el resultado al siguiente. Tú ves todo en el panel.", "Each agent handles part of the work and hands the result to the next. You see everything in the dashboard.")}</p>
          </div>
          <StickySteps
            steps={[
              { n: t("01 · Captación y documentos", "01 · Sourcing and documents"), title: t("Recopila la información", "Gathers the information"), text: `${AGENTS[0][3]} ${AGENTS[1][3]}` },
              { n: t("02 · Anuncios", "02 · Listings"), title: t("Crea el listing", "Creates the listing"), text: AGENTS[2][3] },
              { n: t("03 · Publicación", "03 · Publishing"), title: t("Publica en los portales", "Publishes on the portals"), text: AGENTS[3][3] },
              { n: t("04 · Seguimiento", "04 · Follow-up"), title: t("Hace el seguimiento", "Follows up"), text: AGENTS[4][3] },
            ]}
            panels={[<CollectMockup key="a" />, <ListingMockup key="b" />, <PublishMockup key="c" />, <FollowMockup key="d" />]}
          />
          <div className="ag-roster">
            {AGENTS.map(([n, name, st], i) => (
              <div key={n} className="card ag-agent" data-reveal style={d(i * 0.06)}>
                <span className="ag-av" aria-hidden="true">{n}</span>
                <b>{name}</b>
                <span className={`chip ${st === "ok" ? "ok" : ""}`}><i />{st === "ok" ? t("Disponible", "Available") : t("Próximamente", "Coming soon")}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Conexiones */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">{t("Integraciones", "Integrations")}</div>
            <h2>{t("Del CRM a los portales,", "From CRM to portals,")} <em>{t("sin copiar y pegar.", "without copy and paste.")}</em></h2>
          </div>
          <div className="ag-hub" data-reveal>
            <div className="ag-col">{CRMS.map((c) => <span key={c}>{c}</span>)}</div>
            <div className="ag-wire" aria-hidden="true"><i /><i /><i /></div>
            <div className="ag-core">
              <div className="ag-core-ring" aria-hidden="true" />
              <b>Urbalens<span>.</span></b>
              <small>{t("5 agentes · 20+ fuentes oficiales", "5 agents · 20+ official sources")}</small>
            </div>
            <div className="ag-wire" aria-hidden="true"><i /><i /><i /></div>
            <div className="ag-col">{PORTALS.map((c) => <span key={c}>{c}</span>)}</div>
          </div>
          <p className="muted ag-note" data-reveal>{t("La importación desde el CRM y la API ya están disponibles. La publicación en portales llegará próximamente. Idealista, Fotocasa y el resto de marcas pertenecen a sus propietarios.", "CRM import and the API are available now. Portal publishing is coming soon. Idealista, Fotocasa and the other brands belong to their owners.")}</p>
        </section>

        {/* IA nativa: principios + panel */}
        <section className="lp-dark ag-dark">
          <div data-reveal>
            <div className="eyebrow">{t("IA nativa, con criterio", "AI-native, with judgement")}</div>
            <h2>{t("Agentes que trabajan", "Agents that work")} <em>{t("con datos oficiales.", "with official data.")}</em></h2>
            <div className="ag-principles">
              {PRINCIPLES.map(([title, p]) => <div key={title}><b>{title}</b><p>{p}</p></div>)}
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Link className="btn" href="/panel/alta">{t("Crear cuenta de agencia", "Create an agency account")}</Link><Link className="btn ghost" href="/precios#agencias">{t("Ver precios", "See pricing")}</Link></div>
          </div>
          <div data-reveal style={d(0.12)}><AgencyShowcase /></div>
        </section>

        {/* Preguntas */}
        <section className="lp-sec" id="preguntas">
          <div className="lp-sec-head" data-reveal><div className="eyebrow">{t("Preguntas frecuentes", "FAQ")}</div><h2>{t("Lo que nos preguntan", "What agencies")} <em>{t("las agencias.", "ask us.")}</em></h2></div>
          <div className="lp-faq">{FAQ.map(([q, a], i) => <details key={q} open={i === 0} data-reveal><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        {/* Cierre */}
        <section className="lp-final" data-reveal>
          <h2>{t("Deja el papeleo", "Leave the paperwork")} <br />{t("a tus agentes.", "to your agents.")}</h2>
          <p>{t("30 días de prueba gratis, hasta 10 inmuebles. Importa tu cartera y en minutos tendrás cada expediente en marcha.", "30-day free trial, up to 10 properties. Import your portfolio and within minutes every file will be under way.")}</p>
          <div className="row"><Link className="btn" href="/panel/alta">{t("Probar 30 días gratis", "Try it free for 30 days")}</Link><Link className="btn ghost" href="/login?tipo=agencia">{t("Acceso agencias", "Agency login")}</Link></div>
        </section>
      </div>
    </>
  );
}

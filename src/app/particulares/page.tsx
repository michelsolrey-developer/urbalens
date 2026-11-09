import type { Metadata } from "next";
import Image from "next/image";
import Link from "@/i18n/Link";
import { SearchForm } from "@/components/SearchForm";
import { CountUp, RevealObserver, StickySteps } from "@/components/landing/Motion";
import { DecideMockup, HeroMockup, SearchMockup, SourcesMockup } from "@/components/landing/Mockups";
import { createAdminClient } from "@/lib/supabase/admin";
import { getLang, getT } from "@/i18n/server";
import type { T } from "@/i18n/core";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "For individuals · know where you will live" : "Para particulares · conoce dónde vas a vivir",
    description: en
      ? "Public information on Barcelona neighbourhoods, buildings and flats, organised and explained. Find your ideal place and know the flat before you sign."
      : "Información pública de barrios, edificios y pisos de Barcelona, ordenada y explicada. Encuentra tu lugar ideal y conoce el piso antes de firmar.",
    alternates: { canonical: en ? "/en/particulares" : "/particulares", languages: { es: "/particulares", en: "/en/particulares" } },
  };
}

const content = (t: T) => ({
  SOURCES: [
    [t("Catastro", "Cadastre"), t("edificio y superficie", "building and floor area")], ["Open Data BCN", t("pisos turísticos y locales", "tourist flats and shops")], ["ICAEN", t("certificados energéticos", "energy certificates")],
    ["AMB", t("planeamiento urbanístico", "urban planning")], ["ICGC", t("riesgos y fotos aéreas", "hazards and aerial photos")], ["MITECO", t("zonas inundables", "flood zones")],
    ["Generalitat", t("zona tensionada", "rent-controlled areas")], ["Incasòl", t("fianzas de alquiler", "rental deposits")], ["Mossos d'Esquadra", t("seguridad", "safety")],
    ["XVPCA", t("calidad del aire", "air quality")], ["Red Eléctrica", t("precio de la luz", "electricity prices")], ["BOE · DOGC", t("boletines", "official gazettes")],
    ["PLACSP", t("obras licitadas", "public works tenders")], [t("Mapa de ruido", "Noise map"), t("ruido por calle", "noise by street")], ["Bicing · TMB", t("transporte", "transport")], ["OpenStreetMap", t("servicios cerca", "nearby services")],
  ],
  CHECKS: [
    ["🏨", t("Pisos turísticos", "Tourist flats"), t("Cuántos hay en el edificio y si el tuyo tiene licencia.", "How many there are in the building and whether yours has a licence.")],
    ["🍸", t("Lo que hay debajo", "What's downstairs"), t("Bares, ocio nocturno o locales vacíos en la planta baja.", "Bars, nightlife or empty shops on the ground floor.")],
    ["🏗️", t("Inspección técnica", "Building inspection"), t("Si el edificio debe pasar la ITE y cuándo.", "Whether the building needs its technical inspection (ITE), and when.")],
    ["⚡", t("Certificado energético", "Energy certificate"), t("La letra de tu piso y la del resto del edificio.", "Your flat's rating and the rest of the building's.")],
    ["📐", t("Metros reales", "Real floor area"), t("Lo que dice el anuncio frente a lo que dice Catastro.", "What the listing says versus what the Cadastre says.")],
    ["🗺️", t("Urbanismo", "Zoning"), t("Calificación de la parcela y planes que la afectan.", "The plot's zoning and the plans that affect it.")],
    ["🔊", t("Ruido y aire", "Noise and air"), t("Decibelios en tu calle y NO₂ de la estación más cercana.", "Decibels on your street and NO₂ from the nearest station.")],
    ["🚧", t("Obras alrededor", "Works nearby"), t("Licitaciones, obras municipales y boletines oficiales.", "Tenders, municipal works and official gazettes.")],
    ["💶", t("Coste a 10 años", "10-year cost"), t("ITP, IBI, comunidad, energía y derramas en un número.", "Transfer tax, property tax, service charges, energy and levies in one figure.")],
    ["📄", t("Actas y documentos", "Minutes and documents"), t("La IA lee actas, ITE, nota simple y certificados.", "The AI reads meeting minutes, inspections, registry extracts and certificates.")],
    ["🛰️", t("La manzana desde 1945", "The block since 1945"), t("Fotos aéreas del ICGC de 1945 a hoy.", "ICGC aerial photos from 1945 to today.")],
    ["⚖️", t("Alquiler legal", "Legal rent"), t("Límite de renta en zona tensionada, también de temporada.", "Rent cap in rent-controlled areas, including seasonal lets.")],
  ],
  FAQ: [
    [t("¿De dónde salen los datos?", "Where does the data come from?"), t("Solo de fuentes públicas oficiales: Catastro, Ajuntament de Barcelona, Generalitat, AMB, ICGC, MITECO, Mossos d'Esquadra, Red Eléctrica y otras. Cada dato del informe indica su fuente y puedes ver el estado de todas en la página de fuentes.", "Only from official public sources: the Cadastre, Barcelona City Council, the Generalitat, AMB, ICGC, MITECO, Mossos d'Esquadra, Red Eléctrica and others. Every figure in the report shows its source, and you can check the status of all of them on the sources page.")],
    [t("¿Sustituye a un abogado o a un tasador?", "Does it replace a lawyer or a valuer?"), t("No. Urbalens ordena y explica información pública para que decidas mejor y sepas qué preguntar. No es asesoramiento jurídico ni una tasación oficial.", "No. Urbalens organises and explains public information so you can decide better and know what to ask. It is not legal advice or an official valuation.")],
    [t("¿Qué pasa con los documentos que subo?", "What happens to the documents I upload?"), t("La IA extrae fechas, importes y datos clave, y los cruza con Catastro. No guardamos nombres, DNI ni datos de contacto de las personas que aparecen en ellos.", "The AI extracts dates, amounts and key details and checks them against the Cadastre. We do not store the names, ID numbers or contact details of the people who appear in them.")],
    [t("¿Funciona fuera de Barcelona?", "Does it work outside Barcelona?"), t("Por ahora solo en Barcelona ciudad, donde hemos conectado todas las fuentes municipales. Iremos sumando ciudades.", "For now only in the city of Barcelona, where we have connected all the municipal sources. More cities will follow.")],
    [t("Soy inmobiliaria, ¿cómo lo uso?", "I'm an agency. How do I use it?"), t("Con la plataforma para agencias: importas tu cartera desde el CRM, mantienes el expediente de cada inmueble con alertas de caducidad y compartes informes con tu marca.", "With the agency platform: import your portfolio from your CRM, keep every property's file up to date with expiry alerts and share reports with your branding.")],
  ],
});

async function stats() {
  try {
    const db = createAdminClient();
    const c = async (t: string) => (await db.from(t).select("*", { count: "exact", head: true })).count ?? 0;
    const [huts, locals, pois, noise, ok] = await Promise.all([
      c("tourist_flats"), c("ground_floor_premises"), c("pois"), c("noise_segments"),
      db.from("source_status").select("source", { count: "exact", head: true }).eq("ok", true).then((r) => r.count ?? 0),
    ]);
    return { huts, locals, pois, noise, sources: ok + 14 };
  } catch {
    return null;
  }
}

const dl = (x: string) => ({ "--d": x }) as React.CSSProperties;

export default async function ParticularesPage() {
  const [s, t] = await Promise.all([stats(), getT()]);
  const { SOURCES, CHECKS, FAQ } = content(t);
  const perMonth = <span className="muted" style={{ fontSize: 14, fontFamily: "var(--f-body)" }}> {t("/mes", "/month")}</span>;
  return (
    <>
      <RevealObserver />
      {/* Portada: foto a pantalla completa, titular y una sola acción */}
      <section className="lp-cover" aria-labelledby="lp-cover-h">
        <Image src="/landing/casa.jpg" alt="" fill priority sizes="100vw" className="lp-cover-img" />
        <div className="lp-cover-shade" aria-hidden="true" />
        <div className="wrap wide lp-cover-in">
          <h1 id="lp-cover-h" className="lp-cover-h"><span>{t("Conoce dónde vas a vivir.", "Know where you'll live.")}</span><span>{t("Encuentra tu lugar ideal.", "Find your ideal place.")}</span></h1>
          <div className="lp-cover-side">
            <p>{t("Escribe una dirección de Barcelona y cruzamos más de 20 fuentes oficiales: el edificio, el barrio y lo que va a cambiar alrededor. Con la fuente de cada dato.", "Enter a Barcelona address and we cross-check more than 20 official sources: the building, the neighbourhood and what is going to change around it. With the source of every figure.")}</p>
            <div className="lp-cover-cta">
              <Link href="#informe" className="lp-cta">{t("Crear informe gratis", "Get a free report")} <span aria-hidden="true">→</span></Link>
              <Link href="/" className="lp-cta-ghost">{t("Para agencias", "For agencies")}</Link>
            </div>
            <span className="lp-cover-badge"><i aria-hidden="true" />{t("Datos públicos oficiales · Barcelona", "Official public data · Barcelona")}</span>
          </div>
        </div>
        <a href="#informe" className="lp-cover-down" aria-label={t("Ir al buscador", "Go to the search box")}><span aria-hidden="true" /></a>
      </section>

      <div className="wrap wide">
        {/* Buscador */}
        <section className="lp-hero" id="informe">
          <div>
            <span className="lp-pill" data-reveal><b>Barcelona</b>{t("Datos públicos oficiales, explicados", "Official public data, explained")}</span>
            <h2 className="lp-hero-h" data-reveal style={dl(".08s")}>{t("Empieza por una dirección.", "Start with an address.")} <em>{t("Te lo contamos todo.", "We'll tell you everything.")}</em></h2>
            <p className="sub" data-reveal style={dl(".16s")}>{t("Escribe la calle y el número (y la planta y la puerta si las sabes). Te enseñamos el edificio, el barrio, lo que va a cambiar alrededor y lo que te costará vivir ahí.", "Type the street and number (and the floor and door if you know them). We show you the building, the neighbourhood, what is going to change around it and what it will cost you to live there.")}</p>
            <div data-reveal style={dl(".24s")}><SearchForm /></div>
            <div className="lp-trust" data-reveal style={dl(".3s")}><span>{t("Vista previa sin registro", "Preview without signing up")}</span><span>{t("Fuente en cada dato", "A source for every figure")}</span><span>{t("Listo en segundos", "Ready in seconds")}</span></div>
          </div>
          <div className="lp-hero-art" data-reveal style={dl(".2s")}><HeroMockup /></div>
        </section>
      </div>

      {/* Fuentes en movimiento */}
      <div className="lp-marquee" aria-label={t("Fuentes oficiales conectadas", "Connected official sources")}>
        <div className="track">
          {[...SOURCES, ...SOURCES].map(([a, b], i) => <span key={i} aria-hidden={i >= SOURCES.length}><b>{a}</b> · {b}</span>)}
        </div>
      </div>

      <div className="wrap wide">
        {/* Cómo funciona */}
        <section className="lp-sec" id="como-funciona">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">{t("Cómo funciona", "How it works")}</div>
            <h2>{t("De una dirección a una", "From an address to an")} <em>{t("decisión informada.", "informed decision.")}</em></h2>
          </div>
          <StickySteps
            steps={[
              { n: "01", title: t("Escribe la dirección", "Enter the address"), text: t("O la referencia catastral. Añade planta, puerta, precio y metros del anuncio si los tienes: así comparamos lo que dicen con lo que consta.", "Or the cadastral reference. Add the floor, door, price and the advertised floor area if you have them, so we can compare what the listing says with what is on record.") },
              { n: "02", title: t("Cruzamos más de 20 fuentes", "We cross-check 20+ sources"), text: t("Catastro, Ajuntament, Generalitat, AMB, ICGC, MITECO, Mossos, Red Eléctrica… En segundos, y con la fuente de cada dato.", "Cadastre, City Council, Generalitat, AMB, ICGC, MITECO, Mossos, Red Eléctrica… In seconds, with the source of every figure.") },
              { n: "03", title: t("Decide con todo delante", "Decide with everything in front of you"), text: t("Un semáforo de lo importante, las preguntas que debes hacer en la visita y el coste real de vivir ahí diez años.", "A traffic light for what matters, the questions to ask at the viewing and the real cost of living there for ten years.") },
            ]}
            panels={[<SearchMockup key="a" />, <SourcesMockup key="b" />, <DecideMockup key="c" />]}
          />
        </section>

        {/* Qué revisamos */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">{t("Qué revisamos", "What we check")}</div>
            <h2>{t("Lo que no se ve", "What you can't see")} <em>{t("en la visita.", "at the viewing.")}</em></h2>
            <p>{t("Cada comprobación viene con su fuente y, cuando hace falta, con la pregunta concreta que debes hacer al vendedor.", "Every check comes with its source and, where needed, the specific question to ask the seller.")}</p>
          </div>
          <div className="lp-chips">
            {CHECKS.map(([ic, title, d], i) => (
              <div key={title} className="card lp-chip" data-reveal style={dl(`${(i % 4) * 0.06}s`)}>
                <span className="ic" aria-hidden="true">{ic}</span><div><b>{title}</b><span>{d}</span></div>
              </div>
            ))}
          </div>
        </section>

        {/* Cifras */}
        {s && (
          <section className="lp-sec" data-reveal>
            <div className="lp-stats">
              <div><b><CountUp value={s.sources} suffix="+" /></b><span>{t("fuentes oficiales conectadas", "official sources connected")}</span></div>
              <div><b><CountUp value={s.huts} /></b><span>{t("pisos turísticos con licencia cruzados", "licensed tourist flats cross-checked")}</span></div>
              <div><b><CountUp value={s.locals} /></b><span>{t("locales en planta baja", "ground-floor premises")}</span></div>
              <div><b><CountUp value={s.pois} /></b><span>{t("escuelas, centros de salud, mercados y estaciones", "schools, health centres, markets and stations")}</span></div>
              <div><b><CountUp value={s.noise} /></b><span>{t("tramos de calle con ruido medido", "street sections with measured noise")}</span></div>
            </div>
          </section>
        )}

        {/* Productos */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">{t("De la idea a la firma", "From idea to signing")}</div>
            <h2>{t("Gratis para explorar.", "Free to explore.")} <em>{t("A fondo antes de firmar.", "In depth before you sign.")}</em></h2>
          </div>
          <div className="lp-cards">
            <Link className="card lp-card" href="/explorar" data-reveal><div className="eyebrow">{t("Gratis", "Free")}</div><h3>{t("Encuentra tu zona", "Find your area")}</h3><p>{t("Dinos qué te importa y tu presupuesto. Te enseñamos qué barrios encajan contigo y por qué.", "Tell us what matters to you and your budget. We show you which neighbourhoods suit you and why.")}</p><span className="go">{t("Explorar barrios →", "Explore neighbourhoods →")}</span></Link>
            <Link className="card lp-card" href="/alquiler" data-reveal style={dl(".08s")}><div className="eyebrow">{t("Gratis", "Free")}</div><h3>{t("¿Es legal este alquiler?", "Is this rent legal?")}</h3><p>{t("Compara la renta con el límite de zona tensionada antes de firmar, también en contratos de temporada.", "Compare the rent with the rent-control cap before you sign, including seasonal contracts.")}</p><span className="go">{t("Comprobar renta →", "Check the rent →")}</span></Link>
            <a className="card lp-card" href="#informe" data-reveal style={dl(".16s")}><div className="eyebrow">{t("Antes de comprar", "Before you buy")}</div><h3>{t("Conoce el piso a fondo", "Know the flat inside out")}</h3><p>{t("El edificio, el coste de vivir diez años, lo que va a cambiar alrededor y las actas de la comunidad.", "The building, the cost of living there for ten years, what will change nearby and the residents' association minutes.")}</p><span className="go">{t("Crear informe →", "Get a report →")}</span></a>
          </div>
        </section>

        {/* Precios */}
        <section className="lp-sec" id="precios">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">{t("Precios", "Pricing")}</div>
            <h2>{t("Paga solo por", "Only pay for")} <em>{t("lo que analizas.", "what you analyse.")}</em></h2>
          </div>
          <div className="grid3" style={{ paddingTop: 0 }}>
            <div className="card price" data-reveal><div className="eyebrow">{t("Un piso · pago único", "One flat · one-off payment")}</div><div className="amt">{t("9,99 €", "€9.99")}</div><ul><li>{t("Informe completo con fuente en cada dato", "Full report with a source for every figure")}</li><li>{t("Lector de actas y documentos", "Minutes and document reader")}</li></ul></div>
            <div className="card price hl" data-reveal style={dl(".08s")}><div className="eyebrow">{t("Mensual", "Monthly")}</div><div className="amt">{t("19,99 €", "€19.99")}{perMonth}</div><ul><li>{t("Hasta 3 pisos al mes", "Up to 3 flats a month")}</li><li>{t("Ideal si alquilas", "Ideal if you're renting")}</li></ul></div>
            <div className="card price" data-reveal style={dl(".16s")}><div className="eyebrow">Plus</div><div className="amt">{t("29,99 €", "€29.99")}{perMonth}</div><ul><li>{t("Pisos ilimitados", "Unlimited flats")}</li><li>{t("Ideal si compras", "Ideal if you're buying")}</li></ul></div>
          </div>
          <p className="muted" data-reveal style={{ fontSize: 14, margin: "12px 0 0" }}>{t("IVA incluido. Nota simple del Registro aparte, 12,99 €.", "VAT included. Land registry extract extra, €12.99.")} <Link href="/precios">{t("Ver todos los planes, también para inmobiliarias →", "See all plans, including for agencies →")}</Link></p>
        </section>

        {/* Preguntas */}
        <section className="lp-sec" id="preguntas">
          <div className="lp-sec-head" data-reveal><div className="eyebrow">{t("Preguntas frecuentes", "FAQ")}</div><h2>{t("Lo que nos", "What people")} <em>{t("preguntan.", "ask us.")}</em></h2></div>
          <div className="lp-faq">{FAQ.map(([q, a], i) => <details key={q} open={i === 0} data-reveal><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        {/* Cierre */}
        <section className="lp-final" data-reveal>
          <h2>{t("Antes de firmar,", "Before you sign,")} <br />{t("conoce el piso.", "know the flat.")}</h2>
          <p>{t("Escribe la dirección y en segundos tendrás lo que dicen las fuentes oficiales.", "Enter the address and within seconds you'll have what the official sources say.")}</p>
          <div className="row"><a className="btn" href="#informe">{t("Crear informe", "Get a report")}</a><Link className="btn ghost" href="/explorar">{t("Explorar barrios", "Explore neighbourhoods")}</Link></div>
        </section>
      </div>
    </>
  );
}

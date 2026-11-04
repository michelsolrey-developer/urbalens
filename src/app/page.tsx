import Image from "next/image";
import Link from "next/link";
import { SearchForm } from "@/components/SearchForm";
import { CountUp, RevealObserver, StickySteps } from "@/components/landing/Motion";
import { AgencyShowcase, DecideMockup, HeroMockup, SearchMockup, SourcesMockup } from "@/components/landing/Mockups";
import { createAdminClient } from "@/lib/supabase/admin";

// Las cifras se leen de la base de datos y se refrescan cada hora.
export const revalidate = 3600;

const SOURCES = [
  ["Catastro", "edificio y superficie"], ["Open Data BCN", "pisos turísticos y locales"], ["ICAEN", "certificados energéticos"],
  ["AMB", "planeamiento urbanístico"], ["ICGC", "riesgos y fotos aéreas"], ["MITECO", "zonas inundables"],
  ["Generalitat", "zona tensionada"], ["Incasòl", "fianzas de alquiler"], ["Mossos d'Esquadra", "seguridad"],
  ["XVPCA", "calidad del aire"], ["Red Eléctrica", "precio de la luz"], ["BOE · DOGC", "boletines"],
  ["PLACSP", "obras licitadas"], ["Mapa de ruido", "ruido por calle"], ["Bicing · TMB", "transporte"], ["OpenStreetMap", "servicios cerca"],
];

const CHECKS = [
  ["🏨", "Pisos turísticos", "Cuántos hay en el edificio y si el tuyo tiene licencia."],
  ["🍸", "Lo que hay debajo", "Bares, ocio nocturno o locales vacíos en la planta baja."],
  ["🏗️", "Inspección técnica", "Si el edificio debe pasar la ITE y cuándo."],
  ["⚡", "Certificado energético", "La letra de tu piso y la del resto del edificio."],
  ["📐", "Metros reales", "Lo que dice el anuncio frente a lo que dice Catastro."],
  ["🗺️", "Urbanismo", "Calificación de la parcela y planes que la afectan."],
  ["🔊", "Ruido y aire", "Decibelios en tu calle y NO₂ de la estación más cercana."],
  ["🚧", "Obras alrededor", "Licitaciones, obras municipales y boletines oficiales."],
  ["💶", "Coste a 10 años", "ITP, IBI, comunidad, energía y derramas en un número."],
  ["📄", "Actas y documentos", "La IA lee actas, ITE, nota simple y certificados."],
  ["🛰️", "La manzana desde 1945", "Fotos aéreas del ICGC de 1945 a hoy."],
  ["⚖️", "Alquiler legal", "Límite de renta en zona tensionada, también de temporada."],
];

const FAQ = [
  ["¿De dónde salen los datos?", "Solo de fuentes públicas oficiales: Catastro, Ajuntament de Barcelona, Generalitat, AMB, ICGC, MITECO, Mossos d'Esquadra, Red Eléctrica y otras. Cada dato del informe indica su fuente y puedes ver el estado de todas en la página de fuentes."],
  ["¿Sustituye a un abogado o a un tasador?", "No. Urbalens ordena y explica información pública para que decidas mejor y sepas qué preguntar. No es asesoramiento jurídico ni una tasación oficial."],
  ["¿Qué pasa con los documentos que subo?", "La IA extrae fechas, importes y datos clave, y los cruza con Catastro. No guardamos nombres, DNI ni datos de contacto de las personas que aparecen en ellos."],
  ["¿Funciona fuera de Barcelona?", "Por ahora solo en Barcelona ciudad, donde hemos conectado todas las fuentes municipales. Iremos sumando ciudades."],
  ["Soy inmobiliaria, ¿cómo lo uso?", "Con la plataforma para agencias: importas tu cartera desde el CRM, mantienes el expediente de cada inmueble con alertas de caducidad y compartes informes con tu marca."],
];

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

export default async function Home() {
  const s = await stats();
  return (
    <>
      <RevealObserver />
      {/* Portada: foto a pantalla completa, titular y una sola acción */}
      <section className="lp-cover" aria-labelledby="lp-cover-h">
        <Image src="/landing/casa.jpg" alt="" fill priority sizes="100vw" className="lp-cover-img" />
        <div className="lp-cover-shade" aria-hidden="true" />
        <div className="wrap lp-cover-in">
          <h1 id="lp-cover-h" className="lp-cover-h"><span>Conoce dónde vas a vivir.</span><span>Encuentra tu lugar ideal.</span></h1>
          <div className="lp-cover-side">
            <p>Escribe una dirección de Barcelona y cruzamos más de 20 fuentes oficiales: el edificio, el barrio y lo que va a cambiar alrededor. Con la fuente de cada dato.</p>
            <div className="lp-cover-cta">
              <Link href="#informe" className="lp-cta">Crear informe gratis <span aria-hidden="true">→</span></Link>
              <Link href="/agencias" className="lp-cta-ghost">Para agencias</Link>
            </div>
            <span className="lp-cover-badge"><i aria-hidden="true" />Datos públicos oficiales · Barcelona</span>
          </div>
        </div>
        <a href="#informe" className="lp-cover-down" aria-label="Ir al buscador"><span aria-hidden="true" /></a>
      </section>

      <div className="wrap">
        {/* Buscador: lo que antes estaba en la portada */}
        <section className="lp-hero" id="informe">
          <div>
            <span className="lp-pill" data-reveal><b>Barcelona</b>Datos públicos oficiales, explicados</span>
            <h2 className="lp-hero-h" data-reveal style={{ "--d": ".08s" } as React.CSSProperties}>Empieza por una dirección. <em>Te lo contamos todo.</em></h2>
            <p className="sub" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}>Escribe la calle y el número (y la planta y la puerta si las sabes). Te enseñamos el edificio, el barrio, lo que va a cambiar alrededor y lo que te costará vivir ahí.</p>
            <div data-reveal style={{ "--d": ".24s" } as React.CSSProperties}><SearchForm /></div>
            <div className="lp-trust" data-reveal style={{ "--d": ".3s" } as React.CSSProperties}><span>Vista previa sin registro</span><span>Fuente en cada dato</span><span>Listo en segundos</span></div>
          </div>
          <div className="lp-hero-art" data-reveal style={{ "--d": ".2s" } as React.CSSProperties}><HeroMockup /></div>
        </section>
      </div>

      {/* Fuentes en movimiento */}
      <div className="lp-marquee" aria-label="Fuentes oficiales conectadas">
        <div className="track">
          {[...SOURCES, ...SOURCES].map(([a, b], i) => <span key={i} aria-hidden={i >= SOURCES.length}><b>{a}</b> · {b}</span>)}
        </div>
      </div>

      <div className="wrap">
        {/* Cómo funciona */}
        <section className="lp-sec" id="como-funciona">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">Cómo funciona</div>
            <h2>De una dirección a una <em>decisión informada.</em></h2>
          </div>
          <StickySteps
            steps={[
              { n: "01", title: "Escribe la dirección", text: "O la referencia catastral. Añade planta, puerta, precio y metros del anuncio si los tienes: así comparamos lo que dicen con lo que consta." },
              { n: "02", title: "Cruzamos más de 20 fuentes", text: "Catastro, Ajuntament, Generalitat, AMB, ICGC, MITECO, Mossos, Red Eléctrica… En segundos, y con la fuente de cada dato." },
              { n: "03", title: "Decide con todo delante", text: "Un semáforo de lo importante, las preguntas que debes hacer en la visita y el coste real de vivir ahí diez años." },
            ]}
            panels={[<SearchMockup key="a" />, <SourcesMockup key="b" />, <DecideMockup key="c" />]}
          />
        </section>

        {/* Qué revisamos */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">Qué revisamos</div>
            <h2>Lo que no se ve <em>en la visita.</em></h2>
            <p>Cada comprobación viene con su fuente y, cuando hace falta, con la pregunta concreta que debes hacer al vendedor.</p>
          </div>
          <div className="lp-chips">
            {CHECKS.map(([ic, t, d], i) => (
              <div key={t} className="card lp-chip" data-reveal style={{ "--d": `${(i % 4) * 0.06}s` } as React.CSSProperties}>
                <span className="ic" aria-hidden="true">{ic}</span><div><b>{t}</b><span>{d}</span></div>
              </div>
            ))}
          </div>
        </section>

        {/* Cifras */}
        {s && (
          <section className="lp-sec" data-reveal>
            <div className="lp-stats">
              <div><b><CountUp value={s.sources} suffix="+" /></b><span>fuentes oficiales conectadas</span></div>
              <div><b><CountUp value={s.huts} /></b><span>pisos turísticos con licencia cruzados</span></div>
              <div><b><CountUp value={s.locals} /></b><span>locales en planta baja</span></div>
              <div><b><CountUp value={s.pois} /></b><span>escuelas, centros de salud, mercados y estaciones</span></div>
              <div><b><CountUp value={s.noise} /></b><span>tramos de calle con ruido medido</span></div>
            </div>
          </section>
        )}

        {/* Productos */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">De la idea a la firma</div>
            <h2>Gratis para explorar. <em>A fondo antes de firmar.</em></h2>
          </div>
          <div className="lp-cards">
            <Link className="card lp-card" href="/explorar" data-reveal><div className="eyebrow">Gratis</div><h3>Encuentra tu zona</h3><p>Dinos qué te importa y tu presupuesto. Te enseñamos qué barrios encajan contigo y por qué.</p><span className="go">Explorar barrios →</span></Link>
            <Link className="card lp-card" href="/alquiler" data-reveal style={{ "--d": ".08s" } as React.CSSProperties}><div className="eyebrow">Gratis</div><h3>¿Es legal este alquiler?</h3><p>Compara la renta con el límite de zona tensionada antes de firmar, también en contratos de temporada.</p><span className="go">Comprobar renta →</span></Link>
            <a className="card lp-card" href="#informe" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}><div className="eyebrow">Antes de comprar</div><h3>Conoce el piso a fondo</h3><p>El edificio, el coste de vivir diez años, lo que va a cambiar alrededor y las actas de la comunidad.</p><span className="go">Crear informe →</span></a>
          </div>
        </section>

        {/* Para inmobiliarias */}
        <section className="lp-dark" id="agencias">
          <div data-reveal>
            <div className="eyebrow">Para inmobiliarias · add-on de tu CRM</div>
            <h2>Tu cartera, <em>con información verificada.</em></h2>
            <p>No sustituye a tu CRM: se conecta a él. Cada inmueble con su expediente al día y un informe que tus clientes entienden.</p>
            <ul>
              <li>Importa la cartera desde el CRM o conéctalo por API</li>
              <li>Alertas cuando falta o caduca un documento</li>
              <li>Informes con tu marca y tu comentario firmado</li>
            </ul>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Link className="btn" href="/panel/alta">Crear cuenta de agencia</Link><Link className="btn ghost" href="/agencias">Ver la plataforma</Link></div>
          </div>
          <div data-reveal style={{ "--d": ".12s" } as React.CSSProperties}><AgencyShowcase /></div>
        </section>

        {/* Precios */}
        <section className="lp-sec" id="precios">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">Precios</div>
            <h2>Paga solo por <em>lo que analizas.</em></h2>
          </div>
          <div className="grid3" style={{ paddingTop: 0 }}>
            <div className="card price" data-reveal><div className="eyebrow">Un piso · pago único</div><div className="amt">9,99 €</div><ul><li>Informe completo con fuente en cada dato</li><li>Lector de actas y documentos</li></ul></div>
            <div className="card price hl" data-reveal style={{ "--d": ".08s" } as React.CSSProperties}><div className="eyebrow">Mensual</div><div className="amt">19,99 €<span className="muted" style={{ fontSize: 14, fontFamily: "var(--f-body)" }}> /mes</span></div><ul><li>Hasta 3 pisos al mes</li><li>Ideal si alquilas</li></ul></div>
            <div className="card price" data-reveal style={{ "--d": ".16s" } as React.CSSProperties}><div className="eyebrow">Plus</div><div className="amt">29,99 €<span className="muted" style={{ fontSize: 14, fontFamily: "var(--f-body)" }}> /mes</span></div><ul><li>Pisos ilimitados</li><li>Ideal si compras</li></ul></div>
          </div>
          <p className="muted" data-reveal style={{ fontSize: 13.5, margin: "12px 0 0" }}>IVA incluido. Nota simple del Registro aparte, 12,99 €. <Link href="/precios">Ver todos los planes, también para inmobiliarias →</Link></p>
        </section>

        {/* Preguntas */}
        <section className="lp-sec" id="preguntas">
          <div className="lp-sec-head" data-reveal><div className="eyebrow">Preguntas frecuentes</div><h2>Lo que nos <em>preguntan.</em></h2></div>
          <div className="lp-faq">{FAQ.map(([q, a], i) => <details key={q} open={i === 0} data-reveal><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        {/* Cierre */}
        <section className="lp-final" data-reveal>
          <h2>Antes de firmar, <br />conoce el piso.</h2>
          <p>Escribe la dirección y en segundos tendrás lo que dicen las fuentes oficiales.</p>
          <div className="row"><a className="btn" href="#informe">Crear informe</a><Link className="btn ghost" href="/explorar">Explorar barrios</Link></div>
        </section>
      </div>
    </>
  );
}

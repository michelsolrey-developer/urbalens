import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { RevealObserver, StickySteps } from "@/components/landing/Motion";
import { AgencyShowcase } from "@/components/landing/Mockups";
import { AgentConsole, CollectMockup, FollowMockup, ListingMockup, PublishMockup } from "@/components/landing/AgentMockups";

export const metadata: Metadata = {
  title: { absolute: "Urbalens · El sistema operativo de tu inmobiliaria" },
  description: "El sistema operativo de tu inmobiliaria: agentes de IA que preparan cada operación con datos oficiales (documentación, anuncios, trámites y seguimiento de clientes). Tú solo revisas y firmas.",
  alternates: { canonical: "/" },
};

const d = (s: number) => ({ "--d": `${s}s` }) as React.CSSProperties;

const TASKS = [
  "Pedir la nota simple", "Buscar la referencia catastral", "Comprobar los metros", "Leer el certificado energético", "Revisar la ITE",
  "Redactar el anuncio", "Traducirlo al catalán y al inglés", "Subirlo a Idealista", "Subirlo a Fotocasa", "Cambiar el precio en cada portal",
  "Vigilar caducidades", "Preparar el dossier para el comprador",
];

const BEFORE = [
  ["Recopilar información", "Catastro, Registro, certificados y el propietario, uno por uno"],
  ["Crear el anuncio", "Redactar, traducir y comprobar cada dato a mano"],
  ["Publicar", "La misma ficha copiada en cada portal y cada cambio, otra vez"],
  ["Hacer seguimiento", "Hojas de cálculo y recordatorios para que nada caduque"],
];

const AGENTS = [
  ["01", "Agente de captación", "Disponible", "Con la dirección o la referencia catastral reúne el inmueble: superficie, año, plantas, certificado energético, urbanismo, pisos turísticos y lo que hay en la planta baja. Cruza más de 20 fuentes oficiales."],
  ["02", "Agente documental", "Disponible", "Lee la nota simple, la cédula, la ITE, el IBI, el certificado de deudas y las actas. Extrae fechas e importes, los cruza con Catastro y no guarda nombres ni DNI."],
  ["03", "Agente de anuncios", "Próximamente", "Redacta la descripción en castellano, catalán e inglés a partir de datos verificados, sin inventar metros ni prometer lo que no consta. Tú la revisas y la apruebas."],
  ["04", "Agente de publicación", "Próximamente", "Prepara una sola ficha para Idealista, Fotocasa, Habitaclia y otros portales, y mantiene precio, fotos y estado iguales en todos."],
  ["05", "Agente de seguimiento", "Disponible", "Vigila cada expediente: avisa antes de que caduque un documento, señala lo que bloquea la firma y te dice quién ha abierto el informe que enviaste."],
] as const;

const PRINCIPLES = [
  ["Fuente en cada dato", "Los agentes no inventan: cada cifra enlaza a Catastro, al Ajuntament, a la Generalitat o al documento del que sale."],
  ["Tú decides", "Nada se publica ni se envía sin tu aprobación. Los agentes preparan; tú firmas."],
  ["Sin cambiar de CRM", "Se conecta a Inmovilla, Witei, Mobilia o a tu hoja de cálculo, por CSV o por API."],
  ["Privacidad por diseño", "De los documentos solo guardamos lo que importa del inmueble, nunca datos personales."],
];

const CRMS = ["Inmovilla", "Witei", "Mobilia", "Hoja de cálculo", "API"];
const PORTALS = ["Idealista", "Fotocasa", "Habitaclia", "pisos.com", "Tu web"];

const FAQ = [
  ["¿Qué significa que Urbalens es una empresa de IA nativa?", "Que el producto está construido alrededor de agentes que hacen el trabajo, no de formularios que rellenas tú. Cada agente se ocupa de una parte del día a día del inmueble y deja el resultado listo para que lo revises."],
  ["¿Tengo que dejar mi CRM?", "No. Urbalens es un complemento: importa la cartera desde el CRM por CSV o se conecta por API, y tu equipo sigue trabajando donde ya trabaja."],
  ["¿Puede la IA equivocarse en un anuncio?", "Por eso el agente de anuncios solo usa datos verificados con su fuente y nunca publica sin tu aprobación. Si un dato no consta, no lo pone."],
  ["¿Qué pasa con los documentos de mis clientes?", "Los agentes extraen fechas, importes y datos del inmueble. No guardamos nombres, DNI ni datos de contacto de las personas que aparecen en ellos."],
  ["¿Cuánto cuesta?", "Depende de los inmuebles activos en tu cartera, en venta o en alquiler: Lite, hasta 10 activos, por 199 €/mes; Growth, hasta 50 activos, por 499 €/mes; y Plus, para más de 50 activos, con precio a medida. Precios sin IVA. La nota simple del Registro se paga aparte, 12,99 € por nota."],
];

export default function Home() {
  return (
    <>
      <RevealObserver />
      {/* Portada: foto a pantalla completa, titular y una sola acción */}
      <section className="lp-cover ag-cover" aria-labelledby="ag-cover-h">
        <Image src="/landing/fachada.jpg" alt="" fill priority sizes="100vw" className="lp-cover-img" />
        <div className="lp-cover-shade" aria-hidden="true" />
        <div className="wrap lp-cover-in">
          <h1 id="ag-cover-h" className="lp-cover-h"><span>El sistema operativo</span><span>de tu inmobiliaria.</span></h1>
          <div className="lp-cover-side">
            <p>Agentes de IA que preparan cada operación con datos oficiales: documentación, anuncios, trámites y seguimiento de clientes. Tú solo revisas y firmas.</p>
            <div className="lp-cover-cta">
              <Link href="/panel/alta" className="lp-cta">Probar 30 días gratis <span aria-hidden="true">→</span></Link>
              <a href="#agentes" className="lp-cta-ghost">Ver los agentes</a>
            </div>
            <span className="lp-cover-badge"><i aria-hidden="true" />IA nativa · Para inmobiliarias</span>
          </div>
        </div>
        <a href="#plataforma" className="lp-cover-down" aria-label="Seguir leyendo"><span aria-hidden="true" /></a>
      </section>

      <div className="wrap">
        {/* Lo que antes estaba en la portada */}
        <section className="lp-hero ag-hero" id="plataforma">
          <div>
            <span className="lp-pill" data-reveal><b>IA nativa</b>Agentes para inmobiliarias</span>
            <h2 className="lp-hero-h" data-reveal style={d(0.08)}>Cada inmueble, trabajado. <em>Tú decides.</em></h2>
            <p className="sub" data-reveal style={d(0.16)}>Urbalens pone a trabajar agentes de IA en cada inmueble de tu cartera: recopilan la información, crean el anuncio, lo publican en los portales y hacen el seguimiento. Con la fuente de cada dato y sin cambiar de CRM.</p>
            <div className="ag-cta" data-reveal style={d(0.24)}>
              <Link className="btn acc" href="/panel/alta">Probar 30 días gratis</Link>
              <a className="btn ghost" href="#agentes">Conocer los agentes</a>
            </div>
            <div className="lp-trust" data-reveal style={d(0.3)}><span>Se conecta a tu CRM</span><span>Tú apruebas antes de publicar</span><span>30 días de prueba gratis</span></div>
          </div>
          <div className="lp-hero-art" data-reveal style={d(0.2)}><AgentConsole /></div>
        </section>
      </div>

      {/* Tareas que hacen los agentes */}
      <div className="lp-marquee ag-marquee" aria-label="Tareas que hacen los agentes">
        <div className="track">
          {[...TASKS, ...TASKS].map((t, i) => <span key={i} aria-hidden={i >= TASKS.length}><b>✓</b> {t}</span>)}
        </div>
      </div>

      <div className="wrap">
        {/* El problema */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">El día a día de un agente inmobiliario</div>
            <h2>Menos papeleo. <em>Más visitas y más firmas.</em></h2>
            <p>La mayor parte de la jornada se va en tareas que se repiten con cada inmueble. Son justo las que mejor hace un agente de IA.</p>
          </div>
          <div className="ag-before">
            {BEFORE.map(([t, b], i) => (
              <div key={t} className="card ag-bf" data-reveal style={d(i * 0.08)}>
                <span className="ag-bf-n">0{i + 1}</span>
                <h3>{t}</h3>
                <p className="ag-bf-old">{b}</p>
                <p className="ag-bf-new"><b>Con Urbalens</b> lo hace un agente y tú lo revisas.</p>
              </div>
            ))}
          </div>
        </section>

        {/* Los agentes */}
        <section className="lp-sec" id="agentes">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">Los agentes</div>
            <h2>Cinco agentes, <em>un expediente siempre al día.</em></h2>
            <p>Cada agente se ocupa de una parte del trabajo y le pasa el resultado al siguiente. Tú ves todo en el panel.</p>
          </div>
          <StickySteps
            steps={[
              { n: "01 · Captación y documentos", title: "Recopila la información", text: `${AGENTS[0][3]} ${AGENTS[1][3]}` },
              { n: "02 · Anuncios", title: "Crea el listing", text: AGENTS[2][3] },
              { n: "03 · Publicación", title: "Publica en los portales", text: AGENTS[3][3] },
              { n: "04 · Seguimiento", title: "Hace el seguimiento", text: AGENTS[4][3] },
            ]}
            panels={[<CollectMockup key="a" />, <ListingMockup key="b" />, <PublishMockup key="c" />, <FollowMockup key="d" />]}
          />
          <div className="ag-roster">
            {AGENTS.map(([n, name, st], i) => (
              <div key={n} className="card ag-agent" data-reveal style={d(i * 0.06)}>
                <span className="ag-av" aria-hidden="true">{n}</span>
                <b>{name}</b>
                <span className={`chip ${st === "Disponible" ? "ok" : ""}`}><i />{st}</span>
              </div>
            ))}
          </div>
        </section>

        {/* Conexiones */}
        <section className="lp-sec">
          <div className="lp-sec-head" data-reveal>
            <div className="eyebrow">Integraciones</div>
            <h2>Del CRM a los portales, <em>sin copiar y pegar.</em></h2>
          </div>
          <div className="ag-hub" data-reveal>
            <div className="ag-col">{CRMS.map((c) => <span key={c}>{c}</span>)}</div>
            <div className="ag-wire" aria-hidden="true"><i /><i /><i /></div>
            <div className="ag-core">
              <div className="ag-core-ring" aria-hidden="true" />
              <b>Urbalens<span>.</span></b>
              <small>5 agentes · 20+ fuentes oficiales</small>
            </div>
            <div className="ag-wire" aria-hidden="true"><i /><i /><i /></div>
            <div className="ag-col">{PORTALS.map((c) => <span key={c}>{c}</span>)}</div>
          </div>
          <p className="muted ag-note" data-reveal>La importación desde el CRM y la API ya están disponibles. La publicación en portales llegará próximamente. Idealista, Fotocasa y el resto de marcas pertenecen a sus propietarios.</p>
        </section>

        {/* IA nativa: principios + panel */}
        <section className="lp-dark ag-dark">
          <div data-reveal>
            <div className="eyebrow">IA nativa, con criterio</div>
            <h2>Agentes que trabajan <em>con datos oficiales.</em></h2>
            <div className="ag-principles">
              {PRINCIPLES.map(([t, p]) => <div key={t}><b>{t}</b><p>{p}</p></div>)}
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}><Link className="btn" href="/panel/alta">Crear cuenta de agencia</Link><Link className="btn ghost" href="/precios#agencias">Ver precios</Link></div>
          </div>
          <div data-reveal style={d(0.12)}><AgencyShowcase /></div>
        </section>

        {/* Preguntas */}
        <section className="lp-sec" id="preguntas">
          <div className="lp-sec-head" data-reveal><div className="eyebrow">Preguntas frecuentes</div><h2>Lo que nos preguntan <em>las agencias.</em></h2></div>
          <div className="lp-faq">{FAQ.map(([q, a], i) => <details key={q} open={i === 0} data-reveal><summary>{q}</summary><p>{a}</p></details>)}</div>
        </section>

        {/* Cierre */}
        <section className="lp-final" data-reveal>
          <h2>Deja el papeleo <br />a tus agentes.</h2>
          <p>30 días de prueba gratis, hasta 10 inmuebles. Importa tu cartera y en minutos tendrás cada expediente en marcha.</p>
          <div className="row"><Link className="btn" href="/panel/alta">Probar 30 días gratis</Link><Link className="btn ghost" href="/login?tipo=agencia">Acceso agencias</Link></div>
        </section>
      </div>
    </>
  );
}

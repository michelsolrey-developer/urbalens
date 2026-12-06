import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { SearchForm } from "@/components/SearchForm";
import { getLang, getT } from "@/i18n/server";
import type { T } from "@/i18n/core";

export async function generateMetadata(): Promise<Metadata> {
  const en = (await getLang()) === "en";
  return {
    title: en ? "The report on a flat before you view it" : "El informe de un piso antes de visitarlo",
    description: en
      ? "Enter the address of the flat you like. In a minute you know whether it's worth viewing, what it will cost you each month and what to ask, with official data and the source of each figure."
      : "Escribe la dirección del piso que te interesa. En un minuto sabes si merece la visita, cuánto te costará al mes y qué preguntar, con datos oficiales y la fuente de cada uno.",
    alternates: { canonical: en ? "/en" : "/", languages: { es: "/", en: "/en" } },
  };
}

type Lv = "bien" | "atencion";

/** Estado con icono dibujado y palabra: nunca solo con color. */
function Mark({ lv }: { lv: Lv }) {
  const p = { width: 18, height: 18, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  return lv === "bien"
    ? <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.6 2.6L16 9.6" /></svg>
    : <svg {...p}><path d="M12 4 21 19.5H3z" /><path d="M12 10v4M12 17h.01" /></svg>;
}

const content = (t: T) => ({
  LV: { bien: t("A favor", "In favour"), atencion: t("Atención", "Watch out") } as Record<Lv, string>,
  FINDINGS: [
    ["atencion", t("3 pisos turísticos con licencia en la escalera.", "3 licensed tourist flats on the staircase."), "Registre de Turisme de Catalunya"],
    ["atencion", t("No consta que el edificio haya pasado la ITE.", "No record of the building passing its technical inspection (ITE)."), "Ajuntament de Barcelona"],
    ["bien", t("La renta está un 4 % por debajo del índice.", "The rent is 4% below the reference index."), "Agència de l’Habitatge de Catalunya"],
  ] as [Lv, string, string][],
  QS: [
    [t("¿Sigo adelante?", "Should I go ahead?"), t("Lo que puede hacer que lo descartes, antes de perder una tarde.", "What could make you rule it out, before you lose an afternoon."), "atencion", t("Adelante, pero aclara dos cosas", "Go ahead, but clear up two things")],
    [t("¿Es buen precio?", "Is it a good price?"), t("Comparado con la zona y con el límite legal en zona tensionada.", "Compared with the area and with the legal cap in rent-controlled areas."), "bien", t("4 % bajo el índice", "4% below the index")],
    [t("¿Cuánto me costará?", "What will it cost me?"), t("Al mes y para entrar: renta o hipoteca, suministros, fianza e impuestos.", "Monthly and up front: rent or mortgage, utilities, deposit and taxes."), "bien", t("1.465 € al mes", "€1,465 a month")],
    [t("¿Qué pregunto en la visita?", "What do I ask at the viewing?"), t("Lo que no sale en el anuncio, en una lista para llevar.", "What the listing doesn't say, in a list to take with you."), "atencion", t("4 preguntas", "4 questions")],
    [t("¿Cómo es vivir aquí?", "What's it like to live here?"), t("Ruido, transporte, colegios y comercio, calle por calle.", "Noise, transport, schools and shops, street by street."), "atencion", t("Céntrico, algo ruidoso", "Central, a bit noisy")],
    [t("¿Qué reviso antes de firmar?", "What do I check before signing?"), t("Nota simple, cédula, certificado energético y el contrato.", "Land registry extract, habitability certificate, energy certificate and the contract."), "atencion", t("3 documentos", "3 documents")],
  ] as [string, string, Lv, string][],
  DATA: [
    [t("Superficie construida", "Built floor area"), "75 m²", "Catastro"],
    [t("Año de construcción", "Year built"), "1932", "Catastro"],
    [t("Pisos turísticos en la escalera", "Tourist flats on the staircase"), t("3 de 9", "3 of 9"), "Registre de Turisme de Catalunya"],
    [t("Inspección técnica (ITE)", "Technical inspection (ITE)"), t("No consta", "No record"), "Ajuntament de Barcelona"],
    [t("Certificado energético", "Energy certificate"), t("Letra E", "Rating E"), "ICAEN"],
    [t("Índice de referencia del alquiler", "Rent reference index"), "1.402 €", "Agència de l’Habitatge"],
    [t("Ruido en la fachada", "Noise at the façade"), "63 dB", t("Mapa estratégico de ruido", "Strategic noise map")],
    [t("Zona inundable", "Flood zone"), "No", "SNCZI · MITECO"],
  ] as [string, string, string][],
  FAQ: [
    [t("¿De dónde salen los datos?", "Where does the data come from?"), t("Solo de fuentes públicas oficiales: Catastro, ayuntamientos, comunidades autónomas, SNCZI, registros de pisos turísticos y de certificados energéticos, y otras. Cada dato del informe indica su fuente y puedes ver el estado de todas en la página de fuentes.", "Only from official public sources: the Cadastre, city councils, regional governments, SNCZI, tourist-flat and energy-certificate registers, and others. Every figure in the report shows its source, and you can check the status of all of them on the sources page.")],
    [t("¿Funciona fuera de Barcelona?", "Does it work outside Barcelona?"), t("Sí, con distinta profundidad. En Barcelona ciudad hemos conectado todas las fuentes municipales y autonómicas. En el resto de España el informe usa las fuentes estatales (Catastro, zonas inundables, riesgo sísmico y más) y te dice qué no hemos podido comprobar.", "Yes, with different depth. In the city of Barcelona we have connected every municipal and regional source. Elsewhere in Spain the report uses national sources (Cadastre, flood zones, seismic risk and more) and tells you what we couldn't check.")],
    [t("¿Sustituye a un abogado o a un tasador?", "Does it replace a lawyer or a valuer?"), t("No. Urbalens ordena y explica información pública para que decidas mejor y sepas qué preguntar. No es asesoramiento jurídico ni una tasación oficial.", "No. Urbalens organises and explains public information so you can decide better and know what to ask. It is not legal advice or an official valuation.")],
    [t("¿Qué pasa con los documentos que subo?", "What happens to the documents I upload?"), t("La IA extrae fechas, importes y datos clave, y los cruza con Catastro. No guardamos nombres, DNI ni datos de contacto de las personas que aparecen en ellos.", "The AI extracts dates, amounts and key details and checks them against the Cadastre. We do not store the names, ID numbers or contact details of the people who appear in them.")],
  ],
});

export default async function Home() {
  const t = await getT();
  const { LV, FINDINGS, QS, DATA, FAQ } = content(t);
  return (
    <div className="hm">
      {/* Primera pantalla: qué es, la única acción y un trozo del informe real. */}
      <section className="hm-hero" id="informe" data-enter>
        <div className="wrap wide hm-split">
          <div className="hm-copy">
            <h1>{t("El informe de un piso antes de visitarlo.", "The report on a flat before you view it.")}</h1>
            <p className="hm-lead">{t("Escribe la dirección del piso que te interesa. En un minuto sabes si merece la visita, cuánto te costará al mes y qué preguntar, con datos de registros oficiales y la fuente de cada uno.", "Enter the address of the flat you like. In a minute you know whether it's worth viewing, what it will cost you each month and what to ask, with data from official registers and the source of each figure.")}</p>
            <div className="hm-search"><SearchForm /></div>
            <p className="hm-note">{t("Vista previa gratis, sin registrarte. Con tu cuenta gratuita, los 3 primeros informes completos no cuestan nada; después, 9,99 € por piso. Más de 20 fuentes en Barcelona; en el resto de España, las estatales.", "Free preview, no sign-up. With your free account, your first 3 full reports cost nothing; after that, €9.99 per flat. More than 20 sources in Barcelona; national sources across the rest of Spain.")}</p>
          </div>
          <div className="hm-demo" role="img" aria-label={t("Informe de ejemplo: sí, merece la visita, con dos avisos y un punto a favor, cada uno con su fuente", "Sample report: yes, worth viewing, with two warnings and one point in favour, each with its source")}>
            <div className="hm-demo-h"><b>Carrer de Verdi, Gràcia</b><span>{t("Informe de ejemplo · alquiler, 1.350 € al mes", "Sample report · rent, €1,350 a month")}</span></div>
            <div className="hm-go">
              <p className="hm-qh">{t("¿Sigo adelante?", "Should I go ahead?")}</p>
              <p className="hm-a"><span className="hm-go-mk"><Mark lv="atencion" /></span>{t("Adelante, pero aclara dos cosas antes de decidir.", "Go ahead, but clear up two things before you decide.")}</p>
              <ul className="hm-fs">
                {FINDINGS.map(([lv, text, src]) => (
                  <li key={text} className={lv}><span className="hm-mk"><Mark lv={lv} /></span><div><p><b>{LV[lv]}.</b> {text}</p><small>{src}</small></div></li>
                ))}
              </ul>
            </div>
            <ul className="hm-strip" aria-hidden="true">
              {QS.slice(1).map(([q, , lv, a]) => <li key={q} className={lv}><i />{a}</li>)}
            </ul>
          </div>
        </div>
      </section>

      <section className="hm-sec" aria-labelledby="h-preg">
        <div className="wrap wide hm-split">
          <div>
            <h2 id="h-preg">{t("Las seis preguntas del informe", "The report's six questions")}</h2>
            <p className="hm-sub">{t("No es una lista de datos: cada pregunta tiene su respuesta en una frase y, debajo, la fuente oficial. Así responde el informe de ejemplo:", "It isn't a list of data: each question gets a one-sentence answer with the official source underneath. This is how the sample report answers:")}</p>
          </div>
          <ol className="hm-qs hm-qcards">
            {QS.map(([q, d, lv, a]) => (
              <li key={q} className={lv}>
                <b>{q}</b>
                <span className={`hm-ans ${lv}`}><Mark lv={lv} /><span className="sr">{LV[lv]}: </span>{a}</span>
                <span className="hm-d">{d}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="hm-sec" aria-labelledby="h-fuentes">
        <div className="wrap wide hm-split">
          <div>
            <h2 id="h-fuentes">{t("Los registros oficiales detrás de cada respuesta", "The official registers behind every answer")}</h2>
            <p className="hm-sub">{t("Los portales muestran lo que dice el anunciante. Urbalens lo contrasta con Catastro, el ayuntamiento, la comunidad autónoma y los registros estatales.", "Property portals show what the advertiser says. Urbalens checks it against the Cadastre, the city council, the regional government and national registers.")}</p>
            <ul className="hm-src">
              <li><b>{t("Catastro y Registro", "Cadastre and Land Registry")}</b><span>{t("Metros reales, año del edificio, uso y la nota simple si la pides.", "Real floor area, year built, use and the registry extract if you order it.")}</span></li>
              <li><b>{t("Ayuntamiento y comunidad", "City council and region")}</b><span>{t("Pisos turísticos, ITE, certificado energético y zona tensionada.", "Tourist flats, building inspection, energy certificate and rent control.")}</span></li>
              <li><b>{t("La calle y el barrio", "The street and the area")}</b><span>{t("Ruido, calidad del aire, transporte y servicios a pie.", "Noise, air quality, transport and services on foot.")}</span></li>
            </ul>
            <p className="hm-more"><Link href="/fuentes">{t("Ver todas las fuentes y su estado", "See every source and its status")}</Link></p>
          </div>
          <div className="hm-table" role="img" aria-label={t("Tabla de datos del informe de ejemplo, cada uno con su fuente", "Data table from the sample report, each figure with its source")}>
            <p className="hm-table-h">{t("Todos los datos y sus fuentes · ejemplo", "All the data and its sources · sample")}</p>
            <table className="hm-data">
              <tbody>{DATA.map(([k, v, s]) => <tr key={k}><th scope="row">{k}<small>{s}</small></th><td>{v}</td></tr>)}</tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="hm-sec" id="precios" aria-labelledby="h-precio">
        <div className="wrap wide hm-split">
          <div>
            <h2 id="h-precio">{t("Precios del informe", "Report pricing")}</h2>
            <p className="hm-sub">{t("La vista previa es gratis. Con tu cuenta gratuita, los 3 primeros informes completos no cuestan nada; después pagas solo cuando un piso te interesa de verdad, sin permanencia. IVA incluido.", "The preview is free. With your free account, your first 3 full reports cost nothing; after that you only pay when a flat really interests you, no commitment. VAT included.")}</p>
            <a className="btn acc hm-cta" href="#informe">{t("Ver el informe", "See the report")}</a>
            <p className="hm-free">{t("Gratis y sin registro:", "Free, no sign-up:")} <Link href="/explorar">{t("encuentra tu zona", "find your area")}</Link> · <Link href="/alquiler">{t("¿es legal mi alquiler?", "is my rent legal?")}</Link></p>
          </div>
          <table className="hm-price">
            <tbody>
              <tr><th scope="row">{t("Un piso", "One flat")}<small>{t("El informe completo de una dirección", "The full report on one address")}</small></th><td>{t("9,99 €", "€9.99")}</td></tr>
              <tr><th scope="row">{t("Buscando piso", "Flat hunting")}<small>{t("Hasta 3 pisos al mes", "Up to 3 flats a month")}</small></th><td>{t("19,99 € al mes", "€19.99 a month")}</td></tr>
              <tr><th scope="row">{t("Búsqueda intensa", "Intensive search")}<small>{t("Pisos ilimitados", "Unlimited flats")}</small></th><td>{t("29,99 € al mes", "€29.99 a month")}</td></tr>
              <tr><th scope="row">{t("Nota simple del Registro", "Land registry extract")}<small>{t("Se añade a cualquier informe", "Added to any report")}</small></th><td>{t("12,99 €", "€12.99")}</td></tr>
            </tbody>
          </table>
        </div>
      </section>

      <section className="hm-sec" id="preguntas" aria-labelledby="h-faq">
        <div className="wrap wide hm-split">
          <div>
            <h2 id="h-faq">{t("Preguntas sobre el informe", "Questions about the report")}</h2>
            <p className="hm-ag">{t("¿Trabajas en una inmobiliaria?", "Work at an estate agency?")} <Link href="/agencias">{t("Ver Urbalens para agencias", "See Urbalens for agencies")}</Link></p>
          </div>
          <div className="hm-faq">
            {FAQ.map(([q, a]) => (
              <details key={q}>
                <summary>{q}<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

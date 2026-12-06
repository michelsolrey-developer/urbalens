import Link from "@/i18n/Link";
import { CheckList } from "@/components/CheckList";
import { CostCalculator } from "@/components/CostCalculator";
import { ActasReader } from "@/components/ActasReader";
import { DocumentReader } from "@/components/DocumentReader";
import type { Check, ReportSections, ReportInput, FutureItem } from "@/lib/report/types";
import { askAnswer, costAnswer, lifeAnswer, priceAnswer, signAnswer, type Tone } from "@/lib/report/questions";
import { goVerdict, type GoLevel, type PhotoFinding } from "@/lib/report/advisor";
import { mediaFor } from "@/lib/report/media-core";
import { ReportGallery, ReportTimeline } from "@/components/ReportMedia";
import { ListingPhotos } from "@/components/ListingPhotos";
import { QuestionNav } from "@/components/QuestionNav";
import { VisitList } from "@/components/VisitList";
import { PriceBar } from "@/components/PriceBar";
import { regionOfSections } from "@/lib/region";
import { eur } from "@/lib/format";
import { readableAddress } from "@/lib/report/address";
import { locale, makeT, type Lang } from "@/i18n/core";

const SCOPE: Record<NonNullable<FutureItem["scope"]>, [string, string]> = { parcela: ["En tu parcela", "On your plot"], punto: ["Cerca", "Nearby"], distrito: ["En el distrito", "In the district"], ciudad: ["En la ciudad", "In the city"] };

export type ReportRow = {
  id: string; input: unknown; summary: unknown; sections: unknown; created_at: string;
  properties: unknown; photo_review?: unknown;
};

type PhotoReview = { at: string; count: number; summary: string; findings: PhotoFinding[] };
const GO_TONE: Record<GoLevel, Tone> = { adelante: "bien", aclara: "atencion", para: "problema", descarta: "problema", sin_datos: "sin_datos" };

/** Icono dibujado del estado. Siempre va con la palabra (visible o para lectores de pantalla). */
export function ToneMark({ tone, size = 18 }: { tone: Tone; size?: number }) {
  const p = { width: size, height: size, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (tone === "bien") return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m8 12.5 2.6 2.6L16 9.6" /></svg>;
  if (tone === "atencion") return <svg {...p}><path d="M12 4 21 19.5H3z" /><path d="M12 10v4M12 17h.01" /></svg>;
  if (tone === "problema") return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="m9 9 6 6M15 9l-6 6" /></svg>;
  return <svg {...p}><circle cx="12" cy="12" r="9" /><path d="M8 12h8" /></svg>;
}

const TONE_OF = { red: "problema", amber: "atencion", green: "bien", unknown: "sin_datos" } as const;

/** Cuerpo del informe 2.0: seis preguntas, cada una con su respuesta en una frase y la fuente debajo.
 *  Se usa en /informe/[id] y en el enlace con la marca de la agencia (/r/[token]). */
/** Palabras del informe que no todo el mundo conoce. Solo se enseñan las que aparecen en este informe. */
const GLOSSARY: { re: RegExp; es: [string, string]; en: [string, string] }[] = [
  { re: /valor tasado|appraisal value/i, es: ["Valor tasado", "La media de lo que valen los pisos del municipio según las tasaciones para hipotecas (€/m²). La publica el Ministerio de Vivienda cada trimestre. Es una referencia de la zona, no el precio de este piso."], en: ["Appraisal value", "The average value of homes in the municipality according to mortgage appraisals (€/m²), published quarterly by the Ministry of Housing. It's a reference for the area, not this flat's price."] },
  { re: /valor de referencia|reference value/i, es: ["Valor de referencia", "El valor que el Catastro asigna a cada inmueble. Hacienda lo usa como mínimo para calcular el impuesto de la compra (ITP)."], en: ["Reference value", "The value the Cadastre assigns to each property. The tax office uses it as the minimum base for the purchase tax (ITP)."] },
  { re: /\bITE\b|IITE|inspecci[oó]n t[eé]cnica|building inspection/i, es: ["ITE", "Inspección técnica del edificio: revisión obligatoria de estructura, fachada, cubierta e instalaciones a partir de cierta antigüedad. Si sale desfavorable, la comunidad tiene que hacer obras."], en: ["Building inspection (ITE)", "A mandatory check of the structure, façade, roof and services once a building reaches a certain age. If it fails, the building has to carry out works."] },
  { re: /c[eé]dula|habitability/i, es: ["Cédula de habitabilidad", "El documento que acredita que la vivienda cumple las condiciones mínimas para vivir en ella. En Cataluña hace falta para venderla o alquilarla y para dar de alta el agua y la luz."], en: ["Habitability certificate (cédula)", "The document certifying the home meets the minimum conditions to live in. In Catalonia it's needed to sell or rent and to connect water and electricity."] },
  { re: /nota simple|land registry extract|registry extract/i, es: ["Nota simple", "Un resumen del Registro de la Propiedad: quién es el dueño y si el piso tiene hipotecas, embargos u otras cargas. Se pide en línea por pocos euros."], en: ["Land registry extract (nota simple)", "A summary from the Land Registry: who owns the flat and whether it has mortgages, seizures or other charges. You can order it online for a few euros."] },
  { re: /certificado energ[eé]tico|energy certificate/i, es: ["Certificado energético", "La etiqueta de la A (gasta menos) a la G (gasta más) que indica la energía que consume la vivienda. Es obligatorio para vender o alquilar."], en: ["Energy certificate", "The A (uses least) to G (uses most) label showing how much energy the home consumes. It's mandatory to sell or rent."] },
];

function Glossary({ text, lang }: { text: string; lang: Lang }) {
  const t = makeT(lang);
  const terms = GLOSSARY.filter((g) => g.re.test(text));
  if (!terms.length) return null;
  return (
    <details className="rp-gloss">
      <summary>{t("¿Qué significa…?", "What does it mean?")} <span>{terms.map((g) => g[lang][0]).join(", ")}</span></summary>
      <dl>{terms.map((g) => <div key={g.es[0]}><dt>{g[lang][0]}</dt><dd>{g[lang][1]}</dd></div>)}</dl>
    </details>
  );
}

export function ReportView({ r, signedIn, shared = false, owner = true, before, after, tools, lang = "es" }: { r: ReportRow; signedIn: boolean; shared?: boolean; owner?: boolean; before?: React.ReactNode; after?: React.ReactNode; tools?: React.ReactNode; lang?: Lang }) {
  const t = makeT(lang);
  const e = (n: number) => eur(n, lang);
  const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { ref_catastral: string; address: string | null; year_built: number | null; built_m2: number | null; use: string | null; lat?: number | null } | null;
  const s = r.sections as ReportSections;
  const input = r.input as ReportInput;
  const useful = p?.built_m2 ? Math.round(Number(p.built_m2) * 0.85) : 70;
  const fuentes = s.fuentes ?? [];
  const ok = fuentes.filter((f) => f.ok).length;
  const WORD: Record<Tone, string> = { bien: t("A favor", "In favour"), atencion: t("Atención", "Watch out"), problema: t("Problema", "Problem"), sin_datos: t("Sin datos", "No data") };

  const photos = (r.photo_review ?? null) as PhotoReview | null;
  const go = goVerdict(s, input, lang, photos?.findings ?? []);
  const goTone = GO_TONE[go.level];
  const media = p?.lat ? mediaFor(s.zona?.region) : [];
  const price = priceAnswer(s, input, lang, p?.built_m2 ? Number(p.built_m2) : null);
  const cost = costAnswer(s, input, useful, e, lang);
  const ask = askAnswer(s, lang);
  const life = lifeAnswer(s, lang);
  const sign = signAnswer(input, regionOfSections(s), lang);
  const Q: { id: string; q: string; a: { tone: Tone; short: string } }[] = [
    { id: "veredicto", q: t("¿Sigo adelante?", "Should I go ahead?"), a: { tone: goTone, short: go.title } },
    { id: "precio", q: t("¿Es buen precio?", "Is it a good price?"), a: price },
    { id: "coste", q: t("¿Cuánto me costará?", "What will it cost me?"), a: cost },
    { id: "preguntar", q: t("¿Qué pregunto en la visita?", "What do I ask at the viewing?"), a: ask },
    { id: "vivir", q: t("¿Cómo es vivir aquí?", "What's it like to live here?"), a: life },
    { id: "firmar", q: t("¿Qué reviso antes de firmar?", "What do I check before signing?"), a: sign },
  ];

  const Finding = ({ c }: { c: Check }) => {
    const tone = TONE_OF[c.level];
    return (
      <li className={`rp-f ${tone}`}>
        <span className="rp-mk"><ToneMark tone={tone} /></span>
        <div>
          <p><b>{WORD[tone]}.</b> <span className="rp-ft">{c.title}:</span> {c.detail}</p>
          <small>{c.source}{c.url && <> · <a href={c.url} target="_blank" rel="noopener noreferrer">{t("Consultar", "Check")}</a></>}</small>
        </div>
      </li>
    );
  };
  const SHORT: Record<string, string> = {
    veredicto: t("Veredicto", "Verdict"), precio: t("Precio", "Price"), coste: t("Coste", "Cost"),
    preguntar: t("Visita", "Viewing"), vivir: t("Vivir aquí", "Living here"), firmar: t("Firma", "Signing"),
  };
  const region = regionOfSections(s);
  const isBcn = /^barcelona$/i.test(s.zona?.municipality ?? "");
  const addr = p?.address ? readableAddress(p.address, lang) : { line: input.query, place: null };
  const facts = [
    s.zona?.barri ? `${s.zona.barri}, ${addr.place ?? s.zona.municipality ?? s.zona.district ?? ""}`.replace(/, $/, "") : addr.place ?? s.zona?.municipality ?? null,
    input.price ? (input.kind === "alquiler" ? t(`alquiler de ${e(input.price)} al mes`, `rent of ${e(input.price)} a month`) : t(`venta por ${e(input.price)}`, `for sale at ${e(input.price)}`)) : input.kind === "alquiler" ? t("alquiler", "rental") : t("compra", "purchase"),
    p?.built_m2 ? `${p.built_m2} m² ${t("construidos", "built")}` : null,
    p?.year_built ? t(`edificio de ${p.year_built}`, `built in ${p.year_built}`) : null,
  ].filter(Boolean);

  return (
    <div className="rp">
      <header className="rp-head">
        <div className="wrap rp-head-in">
          <p className="rp-print-brand" aria-hidden="true">Urbalens · {t("informe del piso", "property report")} · {(process.env.NEXT_PUBLIC_SITE_URL || "https://urbalens.com").replace(/^https?:\/\//, "")}/informe/{r.id.slice(0, 8)}…</p>
          <h1>{addr.line}</h1>
          <p className="rp-meta">{facts.join(" · ")}</p>
          <p className="rp-date">{t("Datos consultados el", "Data checked on")} {new Date(r.created_at).toLocaleDateString(locale(lang))}<span className="rp-ref"> · {t("Ref. catastral", "Cadastral ref.")} {p?.ref_catastral}</span></p>
          {!!media.length && <ReportGallery reportId={r.id} items={media} />}
        </div>
      </header>
      <div className="wrap">{before}</div>

      <div className="wrap rp-body">
        <nav className="rp-toc" aria-label={t("Preguntas del informe", "Report questions")}>
          <ol>
            {Q.map((x) => (
              <li key={x.id}><a href={`#${x.id}`}><span className={`rp-mk ${x.a.tone}`}><ToneMark tone={x.a.tone} size={15} /></span><span><b>{x.q}</b><span className="rp-sr"> {WORD[x.a.tone]}. </span><small>{x.a.short}</small></span></a></li>
            ))}
          </ol>
          {!!fuentes.length && <p className="rp-toc-src">{t(`Cruzado con ${ok} fuentes oficiales.`, `Cross-checked with ${ok} official sources.`)} <a href="#fuentes">{t("Ver todas", "See all")}</a></p>}
          {!isBcn && <p className="rp-toc-src">{region === "cataluna"
            ? t("Fuera de Barcelona ciudad usamos las fuentes estatales y las de la Generalitat. Lo que sale «Sin datos» no es que esté bien: es que no hay registro público conectado y te decimos dónde mirarlo.", "Outside the city of Barcelona we use national and Catalan sources. \"No data\" doesn't mean it's fine: there's no connected public register, and we tell you where to check.")
            : t("Fuera de Barcelona usamos las fuentes estatales. Lo que sale «Sin datos» no es que esté bien: es que no hay registro público conectado y te decimos dónde mirarlo.", "Outside Barcelona we use national sources. \"No data\" doesn't mean it's fine: there's no connected public register, and we tell you where to check.")}</p>}
        </nav>

        <div className="rp-col">
          <section id="veredicto" className={`rp-q rp-go ${goTone}`}>
            <h2>{Q[0].q}</h2>
            <p className="rp-go-v"><span className="rp-mk"><ToneMark tone={goTone} size={30} /></span><span>{go.title}</span></p>
            <p className="rp-go-line">{go.line}</p>
            {(!!go.against.length || !!go.favour.length) && (
              <div className="rp-go-cols">
                {!!go.against.length && <div><h3>{t("Lo que pesa en contra", "What counts against it")}</h3><ul className="rp-fs">{go.against.map((x) => (
                  <li key={x.id} className={`rp-f ${x.tone}`}><span className="rp-mk"><ToneMark tone={x.tone} /></span><div><p><b className="rp-sr">{WORD[x.tone]}. </b>{x.text}</p><small>{x.source}</small></div></li>
                ))}</ul>{go.againstTotal > go.against.length && <p className="rp-go-more">{go.againstTotal - go.against.length === 1
                  ? t("Y 1 punto más en las preguntas de abajo.", "And 1 more point in the questions below.")
                  : t(`Y ${go.againstTotal - go.against.length} puntos más en las preguntas de abajo.`, `And ${go.againstTotal - go.against.length} more points in the questions below.`)}</p>}</div>}
                {!!go.favour.length && <div><h3>{t("Lo que juega a favor", "What counts in its favour")}</h3><ul className="rp-fs">{go.favour.map((x) => (
                  <li key={x.id} className="rp-f bien"><span className="rp-mk"><ToneMark tone="bien" /></span><div><p><b className="rp-sr">{WORD.bien}. </b>{x.text}</p><small>{x.source}</small></div></li>
                ))}</ul></div>}
              </div>
            )}
            {!!go.next.length && (
              <>
                <h3>{t("Tu plan, en este orden", "Your plan, in this order")}</h3>
                <ol className="rp-plan">{go.next.map((x) => (
                  <li key={x.id}><div><b>{x.href ? <Link href={x.href}>{x.text}</Link> : x.text}</b><small>{x.why}</small></div></li>
                ))}</ol>
              </>
            )}
            <p className="rp-go-legal">{t("Es nuestra lectura de los datos oficiales que ves en este informe, no asesoramiento jurídico. La decisión es tuya.", "This is our reading of the official data in this report, not legal advice. The decision is yours.")}</p>
            <ol className="rp-sum" aria-label={t("Las respuestas del informe", "The report's answers")}>
              {Q.slice(1).map((x) => (
                <li key={x.id}><a href={`#${x.id}`}><span className={`rp-mk ${x.a.tone}`}><ToneMark tone={x.a.tone} size={15} /></span><b>{x.q}</b><span className="rp-sr"> {WORD[x.a.tone]}. </span><span>{x.a.short}</span></a></li>
              ))}
            </ol>
            {tools}
            <Glossary text={JSON.stringify(r.sections)} lang={lang} />
          </section>
          <QuestionNav
            label={t("Ir a una pregunta", "Jump to a question")}
            items={Q.map((x) => ({ id: x.id, tone: x.a.tone, word: WORD[x.a.tone], label: SHORT[x.id] ?? x.q }))}
          />

          {(photos || (!shared && owner)) && (
            <section id="fotos" className="rp-q">
              <h2>{t("¿Qué se ve en las fotos?", "What do the photos show?")}</h2>
              {photos ? <>
                <p className="rp-a">{photos.summary}</p>
                {!!photos.findings.length && <ul className="rp-fs">{photos.findings.map((f, i) => { const tone = TONE_OF[f.level]; return (
                  <li key={i} className={`rp-f ${tone}`}><span className="rp-mk"><ToneMark tone={tone} /></span><div><p><b>{WORD[tone]}.</b> <span className="rp-ft">{f.title}:</span> {f.detail}</p><small>{t(`Foto ${f.photo}`, `Photo ${f.photo}`)}{f.room ? ` · ${f.room}` : ""}</small></div></li>
                ); })}</ul>}
                <p className="rp-note">{t(`${photos.count} fotos revisadas con IA el ${new Date(photos.at).toLocaleDateString(locale(lang))}. Solo lo que se ve con claridad: compruébalo en la visita.`, `${photos.count} photos checked by AI on ${new Date(photos.at).toLocaleDateString(locale(lang))}. Only what is clearly visible: check it at the viewing.`)}</p>
              </> : <p className="rp-a">{t("Sube las fotos del anuncio y te decimos lo que se ve: humedades, estado, luz y reformas.", "Upload the listing photos and we'll tell you what they show: damp, condition, light and renovations.")}</p>}
              {!shared && owner && <div className="no-print"><ListingPhotos reportId={r.id} signedIn={signedIn} done={photos?.count ?? null} /></div>}
            </section>
          )}

          <section id="precio" className="rp-q">
            <h2>{Q[1].q}</h2>
            <p className="rp-a">{price.answer}</p>
            {price.bar && <PriceBar bar={price.bar} lang={lang} />}
            {!!price.checks.length && <ul className="rp-fs">{price.checks.map((c) => <Finding key={c.id} c={c} />)}</ul>}
            {!!price.metrics.length && (
              <dl className="rp-dl">
                {price.metrics.map((m) => <div key={m.label}><dt>{m.label}</dt><dd><b>{m.value}</b>{m.note && <span>{m.note}</span>}<small>{m.source}</small></dd></div>)}
              </dl>
            )}
            {input.kind === "alquiler" && <p className="rp-why"><Link href={`/alquiler?${new URLSearchParams(Object.entries({ barrio: s.zona?.barri ?? "", m2: String(input.advertisedM2 ?? useful), renta: input.price ? String(input.price) : "" }).filter(([, v]) => v))}`}>{t("Comprueba el límite de renta de este piso", "Check this flat's rent cap")}</Link></p>}
          </section>

          <section id="coste" className="rp-q">
            <h2>{Q[2].q}</h2>
            <p className="rp-a">{cost.answer}</p>
            {!!cost.monthly.length && (
              <table className="rp-cost">
                <caption className="rp-sr">{t("Al mes", "Monthly")}</caption>
                <tbody>
                  {cost.monthly.map((m) => <tr key={m.label}><th scope="row">{m.label}{m.note && <small>{m.note}</small>}</th><td>{e(m.eur)}</td></tr>)}
                  <tr className="tot"><th scope="row">{t("Al mes", "Per month")}</th><td>{e(cost.monthly.reduce((a, b) => a + b.eur, 0))}</td></tr>
                </tbody>
              </table>
            )}
            {!!cost.entry.length && (
              <table className="rp-cost">
                <caption className="rp-sr">{t("Para entrar", "Up front")}</caption>
                <tbody>
                  {cost.entry.map((m) => <tr key={m.label}><th scope="row">{m.label}{m.note && <small>{m.note}</small>}</th><td>{e(m.eur)}</td></tr>)}
                </tbody>
              </table>
            )}
            {input.kind === "compra" && (
              <details className="rp-more">
                <summary>{t("Calcula con tus datos (10 años)", "Work it out with your own figures (10 years)")}<Chevron /></summary>
                <CostCalculator initialPrice={input.price ?? 350000} usefulM2={useful} eurPerKwh={s.energia?.eurPerKwh} kwhPerM2Year={s.energia?.kwhPerM2Year} energyNote={s.energia?.note} />
              </details>
            )}
            {!!s.ayudas?.length && (
              <details className="rp-more">
                <summary>{t(`Ayudas publicadas que pueden reducir derramas o reformas (${s.ayudas.length})`, `Published grants that could reduce levies or renovation costs (${s.ayudas.length})`)}<Chevron /></summary>
                <ul className="rp-links">{s.ayudas.map((a, i) => <li key={i}>{a.url ? <a href={a.url} target="_blank" rel="noopener noreferrer">{a.title}</a> : a.title}<span>{[a.organ, a.date].filter(Boolean).join(" · ")} · BDNS</span></li>)}</ul>
              </details>
            )}
          </section>

          <section id="preguntar" className="rp-q">
            <h2>{Q[3].q}</h2>
            <p className="rp-a">{ask.answer}</p>
            {!!ask.items.length && (
              <VisitList reportId={r.id} list="visita" lang={lang} account={signedIn} items={ask.items.map((c) => ({ id: c.id, title: c.ask ?? c.title, sub: `${c.title} · ${c.source}` }))} />
            )}
          </section>

          <section id="vivir" className="rp-q">
            <h2>{Q[4].q}</h2>
            <p className="rp-a">{life.answer}</p>
            {!!life.checks.length && <ul className="rp-fs">{life.checks.filter((c) => c.level !== "unknown").map((c) => <Finding key={c.id} c={c} />)}</ul>}
            {!!s.cerca?.length && (
              <>
                <h3>{t("A menos de 800 m", "Within 800 m")}</h3>
                <dl className="rp-dl rp-near">{s.cerca.map((n) => <div key={n.kind}><dt>{n.label}</dt><dd><b>{n.distanceM} m</b><span>{n.name}</span></dd></div>)}</dl>
                <p className="rp-note">{t("Distancias en línea recta. Datos © colaboradores de OpenStreetMap (ODbL), Bicing y TMB.", "Straight-line distances. Data © OpenStreetMap contributors (ODbL), Bicing and TMB.")}</p>
              </>
            )}
            {!!media.length && (
              <>
                <h3>{t("La zona a lo largo del tiempo", "The area over time")}</h3>
                <ReportTimeline reportId={r.id} items={media} />
              </>
            )}
            {!!s.futuro.length && (
              <>
                <h3>{t("Lo que va a cambiar alrededor", "What's going to change nearby")}</h3>
                <ul className="rp-links">{s.futuro.map((f, i) => (
                  <li key={i}>
                    {f.url ? <a href={f.url} target="_blank" rel="noopener noreferrer">{f.title}</a> : <b>{f.title}</b>}
                    <span>{[f.scope ? t(...SCOPE[f.scope]) : null, f.detail || null, f.amountEur ? e(f.amountEur) : null, f.date, f.distanceM ? `${f.distanceM} m` : null, f.source].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}</ul>
              </>
            )}
          </section>

          <section id="firmar" className="rp-q">
            <h2>{Q[5].q}</h2>
            <p className="rp-a">{sign.answer}</p>
            <VisitList reportId={r.id} list="firma" lang={lang} account={signedIn} items={sign.docs.map((d) => ({ id: d.id, title: d.title, sub: d.why }))} />
            {!shared && owner && (
              <div className="rp-reader no-print">
                <h3>{t("¿Ya tienes alguno? Súbelo y lo revisamos", "Already have one? Upload it and we'll check it")}</h3>
                <p className="rp-note">{t("Actas, ITE, nota simple, recibo del IBI o certificado energético: extraemos los datos y los cruzamos con Catastro.", "Minutes, building inspection, registry extract, property tax bill or energy certificate: we extract the data and check it against the Cadastre.")}</p>
                <ActasReader reportId={r.id} signedIn={signedIn} />
                {signedIn && <DocumentReader reportId={r.id} signedIn />}
              </div>
            )}
          </section>

          <details id="fuentes" className="rp-all">
            <summary>{t("Todos los datos y sus fuentes", "All the data and its sources")}<Chevron /></summary>
            <h3>{t("El edificio", "The building")}</h3>
            <CheckList checks={s.edificio} lang={lang} />
            <h3>{t("Terreno", "Ground")}</h3>
            <CheckList checks={s.riesgos} lang={lang} />
            <h3>{t("Entorno", "Surroundings")}</h3>
            <CheckList checks={s.entorno ?? []} lang={lang} />
            {!!s.consultas?.length && (
              <>
                <h3>{t("Consultas oficiales", "Official lookups")}</h3>
                <ul className="rp-links">{s.consultas.map((l) => <li key={l.url}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a><span>{l.note}</span></li>)}</ul>
              </>
            )}
            {!!fuentes.length && (
              <>
                <h3>{t(`Fuentes consultadas (${ok} de ${fuentes.length} respondieron)`, `Sources checked (${ok} of ${fuentes.length} responded)`)}</h3>
                <div className="srcs">{fuentes.map((f) => <span key={f.source} className={`chip ${f.ok ? "ok" : "warn"}`}><i />{f.source}</span>)}</div>
              </>
            )}
          </details>

          <p className="rp-legal">{t("Información de fuentes públicas oficiales para ayudarte a decidir. No es asesoramiento jurídico.", "Information from official public sources to help you decide. It is not legal advice.")}</p>
          {after}
        </div>
      </div>
    </div>
  );
}

function Chevron() {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>;
}

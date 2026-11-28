import Link from "@/i18n/Link";
import { CheckList } from "@/components/CheckList";
import { CostCalculator } from "@/components/CostCalculator";
import { ActasReader } from "@/components/ActasReader";
import { DocumentReader } from "@/components/DocumentReader";
import type { Check, ReportSections, ReportInput, FutureItem } from "@/lib/report/types";
import { askAnswer, costAnswer, lifeAnswer, priceAnswer, signAnswer, visitVerdict, type Tone } from "@/lib/report/questions";
import { regionOfSections } from "@/lib/region";
import { eur } from "@/lib/format";
import { locale, makeT, type Lang } from "@/i18n/core";

const SCOPE: Record<NonNullable<FutureItem["scope"]>, [string, string]> = { parcela: ["En tu parcela", "On your plot"], punto: ["Cerca", "Nearby"], distrito: ["En el distrito", "In the district"], ciudad: ["En la ciudad", "In the city"] };

export type ReportRow = {
  id: string; input: unknown; summary: unknown; sections: unknown; created_at: string;
  properties: unknown;
};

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
export function ReportView({ r, signedIn, shared = false, owner = true, before, after, lang = "es" }: { r: ReportRow; signedIn: boolean; shared?: boolean; owner?: boolean; before?: React.ReactNode; after?: React.ReactNode; lang?: Lang }) {
  const t = makeT(lang);
  const e = (n: number) => eur(n, lang);
  const p = (Array.isArray(r.properties) ? r.properties[0] : r.properties) as { ref_catastral: string; address: string | null; year_built: number | null; built_m2: number | null; use: string | null } | null;
  const s = r.sections as ReportSections;
  const input = r.input as ReportInput;
  const useful = p?.built_m2 ? Math.round(Number(p.built_m2) * 0.85) : 70;
  const fuentes = s.fuentes ?? [];
  const ok = fuentes.filter((f) => f.ok).length;
  const WORD: Record<Tone, string> = { bien: t("A favor", "In favour"), atencion: t("Atención", "Watch out"), problema: t("Problema", "Problem"), sin_datos: t("Sin datos", "No data") };

  const visit = visitVerdict(s, lang);
  const price = priceAnswer(s, input, lang);
  const cost = costAnswer(s, input, useful, e, lang);
  const ask = askAnswer(s, lang);
  const life = lifeAnswer(s, lang);
  const sign = signAnswer(input, regionOfSections(s), lang);
  const Q: { id: string; q: string; a: { tone: Tone; short: string } }[] = [
    { id: "visito", q: t("¿Lo visito?", "Should I view it?"), a: visit },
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
  const facts = [
    s.zona?.barri ? `${s.zona.barri}${s.zona.municipality ? `, ${s.zona.municipality}` : s.zona.district ? `, ${s.zona.district}` : ""}` : s.zona?.municipality ?? null,
    input.price ? (input.kind === "alquiler" ? t(`alquiler de ${e(input.price)} al mes`, `rent of ${e(input.price)} a month`) : t(`venta por ${e(input.price)}`, `for sale at ${e(input.price)}`)) : input.kind === "alquiler" ? t("alquiler", "rental") : t("compra", "purchase"),
    p?.built_m2 ? `${p.built_m2} m² ${t("construidos", "built")}` : null,
    p?.year_built ? t(`edificio de ${p.year_built}`, `built in ${p.year_built}`) : null,
  ].filter(Boolean);

  return (
    <div className="rp">
      <header className="rp-head">
        <div className="wrap rp-head-in">
          <h1>{p?.address ?? input.query}</h1>
          <p className="rp-meta">{facts.join(" · ")}</p>
          <p className="rp-date">{t("Datos consultados el", "Data checked on")} {new Date(r.created_at).toLocaleDateString(locale(lang))}<span className="rp-ref"> · {t("Ref. catastral", "Cadastral ref.")} {p?.ref_catastral}</span></p>
        </div>
      </header>
      <div className="wrap">{before}</div>

      <div className="wrap rp-body">
        <nav className="rp-toc" aria-label={t("Preguntas del informe", "Report questions")}>
          <ol>
            {Q.map((x) => (
              <li key={x.id}><a href={`#${x.id}`}><span className={`rp-mk ${x.a.tone}`}><ToneMark tone={x.a.tone} size={15} /><span className="rp-sr">{WORD[x.a.tone]}: </span></span><span><b>{x.q}</b><small>{x.a.short}</small></span></a></li>
            ))}
          </ol>
          {!!fuentes.length && <p className="rp-toc-src">{t(`Cruzado con ${ok} fuentes oficiales.`, `Cross-checked with ${ok} official sources.`)} <a href="#fuentes">{t("Ver todas", "See all")}</a></p>}
        </nav>

        <div className="rp-col">
          <section id="visito" className="rp-q">
            <h2>{Q[0].q}</h2>
            <p className="rp-a">{visit.answer}</p>
            {!!visit.findings.length && <ul className="rp-fs">{visit.findings.map((c) => <Finding key={c.id} c={c} />)}</ul>}
            <ol className="rp-sum" aria-label={t("Las respuestas del informe", "The report's answers")}>
              {Q.slice(1).map((x) => (
                <li key={x.id}><a href={`#${x.id}`}><span className={`rp-mk ${x.a.tone}`}><ToneMark tone={x.a.tone} size={15} /><span className="rp-sr">{WORD[x.a.tone]}: </span></span><b>{x.q}</b><span>{x.a.short}</span></a></li>
              ))}
            </ol>
          </section>

          <section id="precio" className="rp-q">
            <h2>{Q[1].q}</h2>
            <p className="rp-a">{price.answer}</p>
            {!!price.checks.length && <ul className="rp-fs">{price.checks.map((c) => <Finding key={c.id} c={c} />)}</ul>}
            {!!price.metrics.length && (
              <dl className="rp-dl">
                {price.metrics.map((m) => <div key={m.label}><dt>{m.label}</dt><dd><b>{m.value}</b>{m.note && <span>{m.note}</span>}<small>{m.source}</small></dd></div>)}
              </dl>
            )}
            {input.kind === "alquiler" && <p className="rp-why"><Link href="/alquiler">{t("Comprueba el límite de renta de este piso", "Check this flat's rent cap")}</Link></p>}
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
              <ul className="rp-ask">
                {ask.items.map((c) => <li key={c.id}><span className="rp-box" aria-hidden="true" /><div><b>{c.ask}</b><small>{c.title} · {c.source}</small></div></li>)}
              </ul>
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
            <ul className="rp-ask">
              {sign.docs.map((d) => <li key={d.id}><span className="rp-box" aria-hidden="true" /><div><b>{d.title}</b><small>{d.why}</small></div></li>)}
            </ul>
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
            {!!s.historia?.length && (
              <>
                <h3>{t("La manzana a lo largo del tiempo", "The block over time")}</h3>
                <div className="ortho">{s.historia.map((h) => (
                  <figure key={h.year}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={h.url} alt={t(`Vista aérea de la manzana en ${h.year}`, `Aerial view of the block in ${h.year}`)} loading="lazy" />
                    <figcaption>{h.year}</figcaption>
                  </figure>
                ))}</div>
                <p className="rp-note">{t("Ortofotos © Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0).", "Orthophotos © Institut Cartogràfic i Geològic de Catalunya (CC BY 4.0).")}</p>
              </>
            )}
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

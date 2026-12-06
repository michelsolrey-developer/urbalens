/**
 * Informe 2.0: convierte las comprobaciones del informe en las seis preguntas de quien busca piso.
 * Funciones puras (sin red ni base de datos): se prueban en questions.test.ts.
 * Es información con fuente, nunca asesoramiento jurídico.
 */
import type { Check, Level, Metric, ReportInput, ReportSections } from "./types";
import { REGIONS, type RegionId } from "@/lib/region";
import { makeT, type Lang } from "@/i18n/core";

/** Estado de una respuesta: siempre se muestra con icono y palabra, no solo con color. */
export type Tone = "bien" | "atencion" | "problema" | "sin_datos";
export type Answer = { tone: Tone; short: string; answer: string };

const ORDER: Record<Level, number> = { red: 0, amber: 1, green: 2, unknown: 3 };
const toneOf = (l: Level): Tone => (l === "red" ? "problema" : l === "amber" ? "atencion" : l === "green" ? "bien" : "sin_datos");
export const worst = (checks: Check[]): Tone => {
  const known = checks.filter((c) => c.level !== "unknown");
  if (!known.length) return "sin_datos";
  return toneOf([...known].sort((a, b) => ORDER[a.level] - ORDER[b.level])[0].level);
};

/** Todas las comprobaciones del informe, en orden de gravedad. */
export function allChecks(s: ReportSections): Check[] {
  return [...s.edificio, ...s.riesgos, ...(s.entorno ?? [])].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
}

/** ¿Lo visito? El veredicto y los tres hallazgos que más pesan (los graves primero, y uno a favor si cabe). */
export function visitVerdict(s: ReportSections, lang: Lang = "es"): Answer & { findings: Check[] } {
  const t = makeT(lang);
  const checks = allChecks(s).filter((c) => c.level !== "unknown");
  const red = checks.filter((c) => c.level === "red");
  const amber = checks.filter((c) => c.level === "amber");
  const green = checks.filter((c) => c.level === "green");
  const bad = [...red, ...amber];
  const findings = bad.length >= 3 ? bad.slice(0, 3) : [...bad, ...green].slice(0, 3);
  if (red.length) {
    const n = red.length;
    return {
      tone: "problema",
      short: n === 1 ? t("Revisa 1 problema", "Check 1 problem") : t(`Revisa ${n} problemas`, `Check ${n} problems`),
      answer: n === 1
        ? t("Antes de visitarlo, revisa un problema que puede hacerte descartarlo.", "Before viewing it, check one problem that could make you rule it out.")
        : t(`Antes de visitarlo, revisa ${n} problemas que pueden hacerte descartarlo.`, `Before viewing it, check ${n} problems that could make you rule it out.`),
      findings,
    };
  }
  if (amber.length) {
    const n = amber.length;
    return {
      tone: "atencion",
      short: n === 1 ? t("Sí, con una duda", "Yes, with one doubt") : t(`Sí, con ${n} dudas`, `Yes, with ${n} doubts`),
      answer: n === 1
        ? t("Sí. Merece la visita, pero aclara una cosa antes de decidir.", "Yes. It's worth viewing, but clear up one thing before you decide.")
        : t(`Sí. Merece la visita, pero aclara ${n} cosas antes de decidir.`, `Yes. It's worth viewing, but clear up ${n} things before you decide.`),
      findings,
    };
  }
  if (green.length) return { tone: "bien", short: t("Sí", "Yes"), answer: t("Sí. No hemos encontrado nada en los registros que te haga descartarlo.", "Yes. We found nothing in the records that would make you rule it out."), findings };
  return { tone: "sin_datos", short: t("Sin datos suficientes", "Not enough data"), answer: t("No tenemos datos suficientes para responder. Mira lo que sí consta y pregunta el resto en la visita.", "We don't have enough data to answer. See what is on record and ask about the rest at the viewing."), findings };
}

const metric = (m: Metric[], re: RegExp) => m.find((x) => re.test(x.label));

/** ¿Es buen precio? Zona tensionada, metros del anuncio frente a Catastro y los datos oficiales de la zona. */
/** A partir de estas tasaciones por trimestre, el municipio es una ciudad grande con barrios muy distintos. */
export const BIG_CITY_APPRAISALS = 1500;
export type PriceBar = { ask: number; ref: number; prev?: number };

export function priceAnswer(s: ReportSections, input: ReportInput, lang: Lang = "es", builtM2?: number | null): Answer & { checks: Check[]; metrics: Metric[]; bar?: PriceBar } {
  const t = makeT(lang);
  const area = s.edificio.filter((c) => c.id === "superficie");
  const tense = metric(s.mercado, /tensionad|rent-controlled|stressed/i);
  const metrics = s.mercado.filter((m) => m !== tense);
  const areaBad = area.some((c) => c.level === "red" || c.level === "amber");
  const isTense = !!tense && /^(sí|yes)$/i.test(tense.value.trim());
  if (input.kind === "alquiler" && isTense) {
    return { tone: "atencion", short: t("Zona tensionada: tiene límite", "Rent-controlled: capped"), answer: t("Está en zona tensionada: la renta tiene un límite legal. Comprueba que no lo supera antes de firmar.", "It's in a rent-controlled area: the rent has a legal cap. Check it doesn't exceed it before you sign."), checks: area, metrics: tense ? [tense, ...metrics] : metrics };
  }
  if (areaBad) {
    return { tone: "atencion", short: t("Revisa los metros", "Check the floor area"), answer: t("Los metros del anuncio no cuadran con el Catastro: compara el precio por metro con lo que consta.", "The advertised floor area doesn't match the Cadastre: compare the price per square metre with what's on record."), checks: area, metrics: tense ? [tense, ...metrics] : metrics };
  }
  // Compra: precio por metro frente al valor tasado medio del municipio (MIVAU). Referencia, no precio justo.
  const vt = metrics.find((m) => m.eurM2);
  const m2 = input.advertisedM2 ?? builtM2 ?? null;
  if (input.kind !== "alquiler" && input.price && m2 && vt?.eurM2) {
    const ask = input.price / m2;
    const diff = Math.round((ask / vt.eurM2 - 1) * 100);
    const n = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "en" ? "," : ".");
    const pct = `${Math.abs(diff)} %`;
    const all = tense ? [tense, ...metrics] : metrics;
    const whose = input.advertisedM2 ? t("con los metros del anuncio", "using the advertised floor area") : t("con los metros construidos del Catastro", "using the Cadastre's built floor area");
    // En una ciudad grande (muchas tasaciones) la media mezcla barrios muy distintos: no se da por bueno.
    const big = (vt.appraisals ?? 0) >= BIG_CITY_APPRAISALS;
    const tone: Tone = diff > 30 ? "atencion" : !big && diff <= 10 ? "bien" : "sin_datos";
    return {
      tone,
      short: diff >= 0 ? t(`${pct} sobre el valor tasado`, `${pct} above appraised value`) : t(`${pct} bajo el valor tasado`, `${pct} below appraised value`),
      answer: big
        ? t(
          `Pide ${n(ask)} €/m² (${whose}); el valor tasado medio de toda la ciudad es ${n(vt.eurM2)} €/m². En una ciudad grande esa media mezcla barrios muy distintos y las tasaciones suelen quedar por debajo del precio de venta: úsalo para situarte, no para decidir si es caro.`,
          `The asking price is ${n(ask)} €/m² (${whose}); the average appraised value for the whole city is ${n(vt.eurM2)} €/m². In a big city that average mixes very different neighbourhoods and appraisals tend to sit below sale prices: use it to get your bearings, not to judge whether it's expensive.`,
        )
        : t(
          `Pide ${n(ask)} €/m² (${whose}); el valor tasado medio del municipio es ${n(vt.eurM2)} €/m². Es una media de todo el municipio y las tasaciones suelen quedar por debajo del precio de venta: úsalo como referencia, no como precio justo.`,
          `The asking price is ${n(ask)} €/m² (${whose}); the municipality's average appraised value is ${n(vt.eurM2)} €/m². It's an average for the whole municipality and appraisals tend to sit below sale prices: use it as a reference, not as a fair price.`,
        ),
      checks: area,
      metrics: all,
      bar: { ask, ref: vt.eurM2, prev: vt.prevEurM2 },
    };
  }
  if (!metrics.length && !tense) return { tone: "sin_datos", short: t("Sin datos de la zona", "No area data"), answer: t("Aún no tenemos datos oficiales de precios para esta zona.", "We don't have official price data for this area yet."), checks: area, metrics: [] };
  return { tone: "sin_datos", short: t("Compáralo con la zona", "Compare with the area"), answer: t("Compáralo con los precios oficiales de la zona, no con los de los portales.", "Compare it with the official prices for the area, not the portals' prices."), checks: area, metrics: tense ? [tense, ...metrics] : metrics };
}

/** ¿Cuánto me costará? Al mes y para entrar. Compra: coste calculado a 10 años; alquiler: renta + energía estimada. */
export type CostLine = { label: string; note?: string; eur: number };
export function costAnswer(s: ReportSections, input: ReportInput, usefulM2: number, fmt: (n: number) => string, lang: Lang = "es"): Answer & { monthly: CostLine[]; entry: CostLine[] } {
  const t = makeT(lang);
  const kwh = s.energia?.kwhPerM2Year ?? 150;
  const price = s.energia?.eurPerKwh ?? 0.2;
  const energy = Math.round((kwh * usefulM2 * 0.55 * price) / 12);
  const energyNote = s.energia?.kwhPerM2Year ? t("estimada con el certificado energético", "estimated from the energy certificate") : t("estimada: no consta el certificado energético", "estimated: no energy certificate on record");
  if (input.kind === "alquiler") {
    if (!input.price) return { tone: "sin_datos", short: t("Indica la renta", "Enter the rent"), answer: t("Indica la renta del anuncio para calcular cuánto pagarás al mes y para entrar.", "Enter the advertised rent to work out what you'll pay each month and up front."), monthly: [{ label: t("Luz y calefacción", "Electricity and heating"), note: energyNote, eur: energy }], entry: [] };
    const monthly = [{ label: t("Renta", "Rent"), eur: input.price }, { label: t("Luz y calefacción", "Electricity and heating"), note: energyNote, eur: energy }];
    const total = monthly.reduce((a, b) => a + b.eur, 0);
    const entry = [
      { label: t("Fianza legal", "Legal deposit"), note: t("un mes de renta", "one month's rent"), eur: input.price },
      { label: t("Garantía adicional, como máximo", "Additional guarantee, at most"), note: t("hasta dos meses; los honorarios de agencia los paga el propietario", "up to two months; agency fees are paid by the landlord"), eur: input.price * 2 },
    ];
    return { tone: "bien", short: t(`${fmt(total)} al mes`, `${fmt(total)} a month`), answer: t(`Unos ${fmt(total)} al mes, y entre ${fmt(input.price)} y ${fmt(input.price * 3)} para entrar.`, `About ${fmt(total)} a month, and between ${fmt(input.price)} and ${fmt(input.price * 3)} up front.`), monthly, entry };
  }
  const c = s.coste;
  if (!c) return { tone: "sin_datos", short: t("Indica el precio", "Enter the price"), answer: t("Indica el precio para calcular los impuestos de compra y lo que pagarás cada año.", "Enter the price to work out the purchase taxes and what you'll pay every year."), monthly: [], entry: [] };
  const per = (k: number) => Math.round(k / c.years / 12);
  const monthly = [
    { label: "IBI", note: t("impuesto municipal", "municipal property tax"), eur: per(c.running.ibi) },
    { label: t("Comunidad", "Service charges"), note: t("estimada", "estimated"), eur: per(c.running.community) },
    { label: t("Luz y calefacción", "Electricity and heating"), note: energyNote, eur: per(c.running.energy) },
    { label: t("Basuras", "Waste collection"), eur: per(c.running.waste) },
  ];
  const total = monthly.reduce((a, b) => a + b.eur, 0);
  const entry = [
    { label: t("Impuesto de transmisiones (ITP)", "Transfer tax (ITP)"), eur: Math.round(c.itp) },
    { label: t("Notaría, registro y gestoría", "Notary, registry and agency"), note: t("aproximado", "approximate"), eur: Math.round(c.closing) },
  ];
  return { tone: "bien", short: t(`${fmt(total)} al mes sin hipoteca`, `${fmt(total)} a month excl. mortgage`), answer: t(`Unos ${fmt(total)} al mes sin contar la hipoteca, y ${fmt(Math.round(c.entry))} de impuestos y gastos para comprar.`, `About ${fmt(total)} a month excluding the mortgage, and ${fmt(Math.round(c.entry))} in taxes and fees to buy.`), monthly, entry };
}

/** ¿Qué pregunto en la visita? Las preguntas concretas que traen las comprobaciones, las graves primero. */
export function askAnswer(s: ReportSections, lang: Lang = "es"): Answer & { items: Check[] } {
  const t = makeT(lang);
  const items = allChecks(s).filter((c) => c.ask);
  const n = items.length;
  if (!n) return { tone: "bien", short: t("Nada en especial", "Nothing in particular"), answer: t("Los registros no dejan dudas concretas: pregunta lo habitual (gastos, estado y vecinos).", "The records leave no specific doubts: ask the usual (costs, condition and neighbours)."), items };
  return { tone: worst(items) === "problema" ? "problema" : "atencion", short: n === 1 ? t("1 pregunta", "1 question") : t(`${n} preguntas`, `${n} questions`), answer: n === 1 ? t("Una cosa que no sale en el anuncio.", "One thing the listing doesn't say.") : t(`${n} cosas que no salen en el anuncio.`, `${n} things the listing doesn't say.`), items };
}

/** ¿Cómo es vivir aquí? Entorno, terreno y lo que va a cambiar alrededor. */
export function lifeAnswer(s: ReportSections, lang: Lang = "es"): Answer & { checks: Check[] } {
  const t = makeT(lang);
  const checks = [...(s.entorno ?? []), ...s.riesgos].sort((a, b) => ORDER[a.level] - ORDER[b.level]);
  const tone = worst(checks);
  const warn = checks.filter((c) => c.level === "red" || c.level === "amber").length;
  if (tone === "sin_datos") return { tone, short: t("Sin datos de la zona", "No area data"), answer: t("Aún no tenemos datos del entorno para esta dirección.", "We don't have data on the surroundings for this address yet."), checks };
  if (!warn) return { tone: "bien", short: t("Sin avisos", "No warnings"), answer: t("Nada en el entorno ni en el terreno que debas tener en cuenta.", "Nothing in the surroundings or the ground you need to bear in mind."), checks };
  return { tone, short: warn === 1 ? t("1 aviso", "1 warning") : t(`${warn} avisos`, `${warn} warnings`), answer: warn === 1 ? t("Hay un punto del entorno que conviene que conozcas.", "There's one thing about the surroundings you should know.") : t(`Hay ${warn} puntos del entorno que conviene que conozcas.`, `There are ${warn} things about the surroundings you should know.`), checks };
}

/** ¿Qué reviso antes de firmar? Los documentos que tocan según la operación y la comunidad autónoma. */
export type Doc = { id: string; title: string; why: string };
export function signAnswer(input: ReportInput, region: RegionId | null, lang: Lang = "es"): Answer & { docs: Doc[] } {
  const t = makeT(lang);
  const r = region ? REGIONS[region] : null;
  const docs: Doc[] = [
    { id: "nota", title: t("Nota simple del Registro", "Land registry extract (nota simple)"), why: input.kind === "alquiler" ? t("Que quien te alquila es el dueño y si hay cargas.", "That the person renting it to you is the owner, and whether there are charges on it.") : t("Quién es el titular y si hay hipotecas, embargos u otras cargas.", "Who the owner is and whether there are mortgages, seizures or other charges.") },
    { id: "cee", title: t("Certificado energético", "Energy certificate"), why: t("Obligatorio para vender o alquilar; dice cuánto gastarás en energía.", "Required to sell or rent; it tells you how much you'll spend on energy.") },
  ];
  if (r?.cedula === "obligatoria") docs.push({ id: "cedula", title: t("Cédula de habitabilidad vigente", "Valid habitability certificate (cédula)"), why: t(`En ${r.name} es obligatoria para vivir en el piso.`, `In ${r.name} it is required to live in the flat.`) });
  if (input.kind === "alquiler") docs.push({ id: "contrato", title: t("El contrato", "The contract"), why: t("Duración mínima de 5 años (7 si el propietario es una empresa), fianza de un mes y sin gastos de agencia para ti.", "Minimum term of 5 years (7 if the landlord is a company), a one-month deposit and no agency fees for you.") });
  else docs.push({ id: "comunidad", title: t("Certificado de deudas con la comunidad", "Certificate of debts to the residents' association"), why: t("Que el piso está al corriente y si hay derramas aprobadas.", "That the flat is up to date and whether any levies have been approved.") });
  const n = docs.length;
  return { tone: "atencion", short: t(`${n} documentos`, `${n} documents`), answer: input.kind === "alquiler" ? t(`${n} documentos, para saber con quién firmas y qué alquilas.`, `${n} documents, so you know who you're signing with and what you're renting.`) : t(`${n} documentos, para saber qué compras y que no arrastra deudas.`, `${n} documents, so you know what you're buying and that it carries no debts.`), docs };
}

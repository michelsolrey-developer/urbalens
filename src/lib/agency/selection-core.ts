/**
 * Selección de candidatos: comparar a los interesados de un inmueble con datos, ordenarlos y decir por qué.
 * Funciones puras (sin red ni base de datos), con tests en selection.test.ts.
 *
 * Solo cuentan criterios objetivos y legítimos: solvencia acreditada, documentación completa, visita hecha,
 * la oferta (importe, financiación, fecha de entrada) y la rapidez de respuesta. Nunca rasgos protegidos.
 * La IA ordena y explica; la decisión es siempre de una persona (y, si se quiere, del propietario).
 */
import { DOC_LABEL, incomeRatio, incomesFrom, missingKinds, type DocKind, type LeadDoc } from "./agents-core";

export type Financing = "contado" | "hipoteca_aprobada" | "hipoteca_en_estudio" | "sin_definir";
export type OfferStatus = "abierta" | "aceptada" | "rechazada" | "retirada" | "superada";
export type Offer = {
  id: string; lead_id: string; parent_id: string | null; party: "interesado" | "propietario"; amount: number;
  financing: Financing | null; move_in: string | null; deposit_months: number | null; conditions: string | null;
  valid_until: string | null; status: OfferStatus; created_at: string; decided_at: string | null; decided_via: "panel" | "propietario" | null;
};

export type CandidateInput = {
  leadId: string; contactId: string | null; name: string; email: string | null; phone: string | null;
  status: string; source: string | null; createdAt: string; lastActivityAt: string | null;
  docs: LeadDoc[];
  /** Visitas del interesado a este inmueble. */
  visits: { starts_at: string; status: string }[];
  offers: Offer[];
};

export type Signal = { tone: "bien" | "neutro" | "mal"; text: string; source: string };
export type Solvency = "cumple" | "justo" | "no_cumple" | "sin_datos";
export type Ranked = CandidateInput & {
  rank: number; score: number;
  solvency: Solvency; ratio: number | null; income: number | null;
  missing: DocKind[]; docsComplete: boolean;
  visited: boolean; visitAt: string | null;
  offer: Offer | null; counter: Offer | null;
  contractTypes: string[];
  signals: Signal[];
  /** Lo que impide elegirlo hoy (sin ocultarlo: se ve y se puede elegir igualmente). */
  blockers: string[];
};

export type SelectionContext = {
  operation: "venta" | "alquiler" | "alquiler_temporada" | string | null;
  /** Renta mensual o precio de venta pedido. */
  price: number | null;
  incomeMultiple: number | null;
  required: DocKind[];
  now?: Date;
};

const DAY = 86_400_000;
const num = (n: number) => String(n).replace(".", ",");
const eur = (n: number) => `${Math.round(n).toLocaleString("es-ES")} €`;
export const isRental = (op: SelectionContext["operation"]) => op === "alquiler" || op === "alquiler_temporada";

/** La oferta vigente de un interesado: la última abierta o aceptada (y la contraoferta del propietario que la sigue). */
export function currentOffer(offers: Offer[]): { offer: Offer | null; counter: Offer | null } {
  const live = offers.filter((o) => o.status === "abierta" || o.status === "aceptada").sort((a, b) => b.created_at.localeCompare(a.created_at));
  let mine = live.find((o) => o.party === "interesado") ?? null;
  const counter = live.find((o) => o.party === "propietario" && (!mine || o.created_at > mine.created_at)) ?? null;
  if (!counter) return { offer: mine, counter: null };
  // Contraoferta aceptada: es el acuerdo. Abierta: se negocia sobre la oferta a la que responde (ya superada).
  if (counter.status === "aceptada") return { offer: counter, counter: null };
  if (!mine && counter.parent_id) mine = offers.find((o) => o.id === counter.parent_id) ?? null;
  return { offer: mine, counter };
}

const FIN: Record<Financing, { pts: number; text: string; tone: Signal["tone"] }> = {
  contado: { pts: 25, text: "Paga al contado", tone: "bien" },
  hipoteca_aprobada: { pts: 20, text: "Hipoteca aprobada", tone: "bien" },
  hipoteca_en_estudio: { pts: 5, text: "Hipoteca en estudio: aún no aprobada", tone: "neutro" },
  sin_definir: { pts: 0, text: "Sin financiación definida", tone: "mal" },
};
export const FINANCING_LABEL: Record<Financing, string> = { contado: "Al contado", hipoteca_aprobada: "Hipoteca aprobada", hipoteca_en_estudio: "Hipoteca en estudio", sin_definir: "Sin definir" };

/** Evalúa a un candidato: puntos por criterio, señales legibles con su fuente y lo que le bloquea. */
export function evaluate(c: CandidateInput, ctx: SelectionContext): Omit<Ranked, "rank"> {
  const now = ctx.now ?? new Date();
  const rental = isRental(ctx.operation);
  const signals: Signal[] = [];
  const blockers: string[] = [];
  let score = 0;

  // Solvencia (alquiler): ingresos netos acreditados frente a la renta.
  const incomes = incomesFrom(c.docs);
  const income = incomes.length ? incomes.reduce((a, b) => a + b, 0) : null;
  const ratio = rental ? incomeRatio(incomes, ctx.price) : null;
  const multiple = ctx.incomeMultiple ?? 3;
  let solvency: Solvency = "sin_datos";
  const nominas = c.docs.filter((d) => d.kind === "nomina").length;
  const docSource = nominas ? `${nominas} nómina${nominas === 1 ? "" : "s"} leída${nominas === 1 ? "" : "s"} por la IA` : "Renta o trimestres leídos por la IA";
  if (rental) {
    if (ratio == null) {
      signals.push({ tone: "neutro", text: "Aún no ha acreditado ingresos", source: "Documentos recibidos" });
    } else if (ratio >= multiple) {
      solvency = "cumple"; score += 40;
      signals.push({ tone: "bien", text: `Ingresos de ${num(ratio)} × la renta (pides ${num(multiple)} ×)`, source: docSource });
    } else if (ratio >= multiple * 0.85) {
      solvency = "justo"; score += 15;
      signals.push({ tone: "neutro", text: `Ingresos de ${num(ratio)} × la renta: justo por debajo de tu mínimo (${num(multiple)} ×)`, source: docSource });
    } else {
      solvency = "no_cumple"; score -= 20;
      signals.push({ tone: "mal", text: `Ingresos de ${num(ratio)} × la renta: no llega a tu mínimo (${num(multiple)} ×)`, source: docSource });
      blockers.push("No llega al mínimo de ingresos");
    }
  }
  const contractTypes = [...new Set(c.docs.map((d) => d.contract_type).filter((x): x is string => !!x))];
  if (rental && contractTypes.length) {
    if (contractTypes.includes("indefinido")) { score += 10; signals.push({ tone: "bien", text: "Contrato indefinido", source: "Contrato de trabajo o nómina" }); }
    else if (contractTypes.includes("autonomo")) { score += 6; signals.push({ tone: "neutro", text: "Autónomo", source: "Renta o trimestres" }); }
    else if (contractTypes.includes("temporal")) { score += 3; signals.push({ tone: "neutro", text: "Contrato temporal", source: "Contrato de trabajo o nómina" }); }
  }

  // Documentación completa según lo que pide la agencia.
  const missing = rental ? missingKinds(ctx.required, c.docs) : [];
  const docsComplete = rental ? c.docs.length > 0 && missing.length === 0 : true;
  if (rental) {
    if (docsComplete) { score += 20; signals.push({ tone: "bien", text: "Documentación completa", source: "Documentos recibidos" }); }
    else if (c.docs.length) { score -= 5 * missing.length; signals.push({ tone: "neutro", text: `Falta: ${missing.map((k) => DOC_LABEL[k]).join(", ")}`, source: "Documentos recibidos" }); }
  }

  // Visita.
  const done = c.visits.filter((v) => v.status !== "cancelada" && new Date(v.starts_at) <= now).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  const next = c.visits.filter((v) => v.status !== "cancelada" && new Date(v.starts_at) > now).sort((a, b) => a.starts_at.localeCompare(b.starts_at));
  const visited = done.length > 0;
  if (visited) { score += rental ? 15 : 10; signals.push({ tone: "bien", text: "Ha visitado el inmueble", source: "Agenda de visitas" }); }
  else if (next.length) { score += 5; signals.push({ tone: "neutro", text: "Tiene una visita reservada", source: "Agenda de visitas" }); }
  else { signals.push({ tone: "neutro", text: "Aún no ha visitado el inmueble", source: "Agenda de visitas" }); if (!rental) blockers.push("No ha visitado el inmueble"); }

  // Oferta.
  const { offer, counter } = currentOffer(c.offers);
  if (offer && ctx.price) {
    const r = offer.amount / ctx.price;
    const diff = Math.round((r - 1) * 1000) / 10;
    const vs = diff === 0 ? "igual al precio pedido" : `${diff > 0 ? "+" : ""}${num(diff)} % sobre lo pedido`;
    if (rental) {
      score += r >= 1 ? 10 : r >= 0.95 ? 4 : 0;
      signals.push({ tone: r >= 1 ? "bien" : r >= 0.95 ? "neutro" : "mal", text: `Ofrece ${eur(offer.amount)} al mes (${vs})`, source: "Oferta registrada" });
      if (offer.move_in) {
        const days = Math.round((new Date(offer.move_in).getTime() - now.getTime()) / DAY);
        if (days <= 30) { score += 5; signals.push({ tone: "bien", text: `Puede entrar ${days <= 0 ? "ya" : `en ${days} días`}`, source: "Oferta registrada" }); }
        else signals.push({ tone: "neutro", text: `Entraría en ${days} días`, source: "Oferta registrada" });
      }
    } else {
      score += r >= 1 ? 40 : r >= 0.95 ? 25 : r >= 0.9 ? 10 : 0;
      signals.push({ tone: r >= 0.95 ? "bien" : r >= 0.9 ? "neutro" : "mal", text: `Ofrece ${eur(offer.amount)} (${vs})`, source: "Oferta registrada" });
      const f = FIN[offer.financing ?? "sin_definir"];
      score += f.pts;
      signals.push({ tone: f.tone, text: f.text, source: "Oferta registrada" });
      if (offer.financing === "hipoteca_en_estudio" || offer.financing === "sin_definir" || !offer.financing) blockers.push("Financiación sin confirmar");
    }
    if (offer.valid_until && new Date(`${offer.valid_until}T23:59:59`) < now) { blockers.push("Su oferta ha caducado"); }
    if (offer.status === "aceptada") signals.push({ tone: "bien", text: "Oferta aceptada", source: offer.decided_via === "propietario" ? "Decisión del propietario" : "Decisión de la agencia" });
  } else if (!rental) {
    signals.push({ tone: "neutro", text: "Aún no ha hecho oferta", source: "Ofertas" });
    blockers.push("Sin oferta");
  }

  // Rapidez: si sigue activo en la conversación.
  if (c.lastActivityAt) {
    const days = (now.getTime() - new Date(c.lastActivityAt).getTime()) / DAY;
    if (days <= 3) { score += 5; signals.push({ tone: "bien", text: "Responde rápido", source: "Actividad del CRM" }); }
    else if (days > 14) { score -= 5; signals.push({ tone: "mal", text: `Sin noticias desde hace ${Math.round(days)} días`, source: "Actividad del CRM" }); }
  }

  return {
    ...c, score, solvency, ratio, income, missing, docsComplete, visited, visitAt: done[0]?.starts_at ?? next[0]?.starts_at ?? null,
    offer, counter, contractTypes, signals, blockers,
  };
}

/** Ordena a los candidatos: primero los que no tienen bloqueos, después por puntos y, a igualdad, por quién llegó antes. */
export function rankCandidates(cands: CandidateInput[], ctx: SelectionContext): Ranked[] {
  return cands
    .filter((c) => c.status !== "perdido")
    .map((c) => evaluate(c, ctx))
    .sort((a, b) => (a.blockers.length ? 1 : 0) - (b.blockers.length ? 1 : 0) || b.score - a.score || a.createdAt.localeCompare(b.createdAt))
    .map((c, i) => ({ ...c, rank: i + 1 }));
}

/** Por qué el primero va delante del segundo, en una frase. null si no hay con quién comparar. */
export function whyFirst(r: Ranked[]): string | null {
  const [a, b] = r;
  if (!a || !b) return null;
  const good = (x: Ranked) => x.signals.filter((s) => s.tone === "bien").map((s) => s.text);
  const extra = good(a).filter((t) => !good(b).includes(t));
  if (b.blockers.length && !a.blockers.length) return `${first(a.name)} va delante: ${b.blockers[0].toLowerCase()} en el caso de ${first(b.name)}.`;
  if (extra.length) return `${first(a.name)} va delante por: ${extra.slice(0, 3).map((t) => t.charAt(0).toLowerCase() + t.slice(1)).join("; ")}.`;
  return `${first(a.name)} y ${first(b.name)} están muy igualados: decide con lo que sabéis de la visita.`;
}

/** Nombre de pila (y la inicial del apellido) para enseñar al propietario sin dar más datos de los necesarios. */
export const first = (name: string) => name.trim().split(/\s+/)[0] ?? name;
export function ownerAlias(name: string) {
  const [f, ...rest] = name.trim().split(/\s+/);
  const ini = rest.find((w) => w.length > 2)?.[0];
  return ini ? `${f} ${ini.toUpperCase()}.` : f ?? "Candidato";
}

/** Lo que ve el propietario de cada candidato: sin documentos, sin empleador, sin contacto. */
export function ownerView(r: Ranked, rental: boolean) {
  return {
    leadId: r.leadId, alias: ownerAlias(r.name), rank: r.rank,
    solvency: rental ? r.solvency : null, ratio: rental ? r.ratio : null,
    docsComplete: r.docsComplete, visited: r.visited,
    contract: r.contractTypes.includes("indefinido") ? "Contrato indefinido" : r.contractTypes.includes("autonomo") ? "Autónomo" : r.contractTypes.includes("temporal") ? "Contrato temporal" : null,
    offer: r.offer ? { amount: r.offer.amount, financing: r.offer.financing, move_in: r.offer.move_in, conditions: r.offer.conditions } : null,
    counter: r.counter?.status === "abierta" ? { amount: r.counter.amount } : null,
    signals: r.signals.filter((s) => s.source !== "Actividad del CRM").map((s) => ({ tone: s.tone, text: s.text })),
    blockers: r.blockers,
  };
}
export type OwnerCandidate = ReturnType<typeof ownerView>;

/** Mensaje amable para quien no ha sido elegido (lo revisa y envía una persona). */
export function notChosenMessage(o: { name: string; address: string; agency: string; rental: boolean }) {
  return `Hola, ${first(o.name)}:

Gracias por tu interés en ${o.address} y por el tiempo que nos has dedicado. El propietario ha elegido otra ${o.rental ? "candidatura" : "oferta"}, así que esta vez no podremos seguir adelante.

Si te parece bien, te avisamos cuando tengamos otros inmuebles que encajen con lo que buscas.

Un saludo,
el equipo de ${o.agency}`;
}

/** Mensaje al propietario con el enlace para ver la terna y elegir. */
export function ownerShortlistMessage(o: { owner: string | null; address: string; agency: string; count: number; link: string; rental: boolean }) {
  return `Hola${o.owner ? `, ${first(o.owner)}` : ""}:

Te enviamos los ${o.count} ${o.rental ? "candidatos" : "compradores"} que mejor encajan para ${o.address}, ordenados y con el motivo de cada posición: ingresos acreditados, documentación, visita y oferta.

Puedes verlos y decirnos con quién prefieres seguir en este enlace:
${o.link}

No incluye documentos ni datos de contacto: solo lo necesario para decidir. Cualquier duda, nos dices.

Un saludo,
el equipo de ${o.agency}`;
}

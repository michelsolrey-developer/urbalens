/**
 * «¿Sigo adelante?»: el veredicto del informe para particulares, como lo daría un asesor que ha leído todos
 * los registros. Cuatro salidas, cada una con sus motivos (con fuente) y un plan de pasos concretos.
 * Funciones puras: se prueban en advisor.test.ts. Es nuestra lectura de datos oficiales, no asesoramiento jurídico.
 */
import type { Check, ReportInput, ReportSections } from "./types";
import { allChecks, signAnswer } from "./questions";
import { regionOfSections } from "@/lib/region";
import { makeT, type Lang } from "@/i18n/core";

export type GoLevel = "adelante" | "aclara" | "para" | "descarta" | "sin_datos";
export type Reason = { id: string; text: string; source: string; tone: "bien" | "atencion" | "problema" };
export type Step = { id: string; text: string; why: string; href?: string };
export type PhotoFinding = { photo: number; room: string | null; level: "red" | "amber" | "green"; title: string; detail: string };
export type GoVerdict = { level: GoLevel; title: string; line: string; against: Reason[]; favour: Reason[]; next: Step[]; /** Cuántos puntos en contra hay en total (la lista muestra los 3 primeros). */ againstTotal: number };

/** Problemas de fondo: si están en rojo, el piso no sirve para lo que se busca salvo que se resuelvan por escrito. */
const DECISIVE = new Set(["uso", "calificacion"]);

const reasonOf = (c: Check): Reason => ({ id: c.id, text: `${c.title}: ${c.detail}`, source: c.source, tone: c.level === "red" ? "problema" : c.level === "amber" ? "atencion" : "bien" });

/** Lo que dicen las fotos del anuncio, como motivos (fuente: las fotos, leídas por IA). */
const photoReason = (f: PhotoFinding, t: ReturnType<typeof makeT>): Reason => ({
  id: `foto-${f.photo}-${f.title}`, text: `${f.title}: ${f.detail}`, tone: f.level === "red" ? "problema" : f.level === "amber" ? "atencion" : "bien",
  source: t(`Foto ${f.photo}${f.room ? ` · ${f.room}` : ""} del anuncio, leída con IA`, `Listing photo ${f.photo}${f.room ? ` · ${f.room}` : ""}, read by AI`),
});

export function goVerdict(s: ReportSections, input: ReportInput, lang: Lang = "es", photos: PhotoFinding[] = []): GoVerdict {
  const t = makeT(lang);
  const checks = allChecks(s).filter((c) => c.level !== "unknown");
  const red = checks.filter((c) => c.level === "red");
  const amber = checks.filter((c) => c.level === "amber");
  const green = checks.filter((c) => c.level === "green");
  const tense = s.mercado.find((m) => /tensionad|rent-controlled|stressed/i.test(m.label));
  const isTense = input.kind === "alquiler" && !!tense && /^(sí|yes)$/i.test(tense.value.trim());
  const pRed = photos.filter((f) => f.level === "red"), pAmber = photos.filter((f) => f.level === "amber"), pGreen = photos.filter((f) => f.level === "green");

  const against: Reason[] = [...red.map(reasonOf), ...pRed.map((f) => photoReason(f, t)), ...amber.map(reasonOf), ...pAmber.map((f) => photoReason(f, t))];
  if (isTense) against.push({ id: "tensionada", tone: "atencion", source: tense!.source, text: t("Zona tensionada: la renta tiene un límite legal. Comprueba que el precio no lo supera.", "Rent-controlled area: the rent has a legal cap. Check the price doesn't exceed it.") });
  const favour: Reason[] = [...green.map(reasonOf), ...pGreen.map((f) => photoReason(f, t))].slice(0, 3);
  const next = planSteps(s, input, [...red, ...amber], isTense, lang, [...pRed, ...pAmber]);
  const top = against.slice(0, 3);

  const decisive = red.find((c) => DECISIVE.has(c.id));
  if (decisive) return {
    level: "descarta", title: t("Descártalo", "Rule it out"), against: top, againstTotal: against.length, favour, next,
    line: t(`Hay un problema de fondo: ${decisive.title.toLowerCase()}. Con estos datos no merece la pena seguir, salvo que el vendedor lo resuelva por escrito.`, `There's a fundamental problem: ${decisive.title.toLowerCase()}. On this data it isn't worth going further unless the seller resolves it in writing.`),
  };
  const serious = red.length + pRed.length;
  if (serious) return {
    level: "para", title: t("Para: hay algo serio", "Stop: there's something serious"), against: top, againstTotal: against.length, favour, next,
    line: serious === 1
      ? t("Hay un problema que puede hacerte descartarlo. Resuélvelo antes de dedicarle más tiempo o dinero.", "There's one problem that could make you rule it out. Resolve it before spending more time or money.")
      : t(`Hay ${serious} problemas que pueden hacerte descartarlo. Resuélvelos antes de dedicarle más tiempo o dinero.`, `There are ${serious} problems that could make you rule it out. Resolve them before spending more time or money.`),
  };
  const doubts = amber.length + pAmber.length + (isTense ? 1 : 0);
  if (doubts) return {
    level: "aclara", title: t("Adelante, pero aclara esto antes", "Go ahead, but clear this up first"), against: top, againstTotal: against.length, favour, next,
    line: doubts === 1
      ? t("Merece la visita. Aclara una cosa antes de ofertar o firmar.", "It's worth viewing. Clear up one thing before you offer or sign.")
      : t(`Merece la visita. Aclara ${doubts} cosas antes de ofertar o firmar.`, `It's worth viewing. Clear up ${doubts} things before you offer or sign.`),
  };
  if (green.length + pGreen.length >= 3) return {
    level: "adelante", title: t("Adelante", "Go ahead"), against: [], againstTotal: 0, favour, next,
    line: t("Los registros oficiales no muestran nada que te haga descartarlo. Visítalo y pide los documentos antes de firmar.", "The official records show nothing that would make you rule it out. View it and ask for the documents before you sign."),
  };
  return {
    level: "sin_datos", title: t("Aún no podemos decirlo", "We can't say yet"), against: top, againstTotal: against.length, favour, next,
    line: t("Los registros no tienen datos suficientes de este piso. Sigue el plan: lo que falta se aclara en la visita y con los documentos.", "The records don't hold enough data on this flat. Follow the plan: what's missing gets cleared up at the viewing and with the documents."),
  };
}

/** El plan: qué hacer ahora, en orden. Primero lo que puede tumbar la operación; después, los documentos. Máximo 5 pasos. */
export function planSteps(s: ReportSections, input: ReportInput, issues: Check[], isTense: boolean, lang: Lang = "es", photoIssues: PhotoFinding[] = []): Step[] {
  const t = makeT(lang);
  const steps: Step[] = [];
  for (const c of issues) if (c.ask && steps.length < 3) steps.push({ id: `ask-${c.id}`, text: c.ask, why: c.title });
  for (const f of photoIssues) if (steps.length < 3) steps.push({ id: `foto-${f.photo}`, text: t(`Mira de cerca en la visita: ${f.title.toLowerCase()}.`, `Look closely at the viewing: ${f.title.toLowerCase()}.`), why: t(`Se ve en la foto ${f.photo} del anuncio.`, `Visible in listing photo ${f.photo}.`) });
  if (isTense) steps.push({ id: "renta", text: t("Calcula el límite de renta de este piso", "Work out this flat's rent cap"), why: t("En zona tensionada, pagar por encima del límite es recuperable.", "In a rent-controlled area, rent above the cap can be reclaimed."), href: "/alquiler" });
  const docs = signAnswer(input, regionOfSections(s), lang).docs;
  for (const d of docs) if (steps.length < 5) steps.push({ id: `doc-${d.id}`, text: t(`Pide: ${d.title.charAt(0).toLowerCase()}${d.title.slice(1)}`, `Ask for: ${d.title.charAt(0).toLowerCase()}${d.title.slice(1)}`), why: d.why });
  return steps.slice(0, 5);
}

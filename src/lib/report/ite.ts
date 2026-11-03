import type { Check } from "./types";

/**
 * Inspección técnica de edificios en Cataluña (Decret 67/2015):
 * obligatoria antes de los 45 años, contando desde el año del Catastro, y cada 10 años después.
 * Calendario transitorio para plurifamiliares anteriores a 1971.
 */
export function iteDue(yearBuilt: number, now = new Date()): { firstDue: number; nextDue: number; mandatory: boolean } {
  let firstDue: number;
  if (yearBuilt <= 1950) firstDue = 2012;
  else if (yearBuilt <= 1960) firstDue = 2015;
  else if (yearBuilt <= 1971) firstDue = 2016;
  else firstDue = yearBuilt + 45;
  const year = now.getFullYear();
  let nextDue = firstDue;
  while (nextDue < year) nextDue += 10;
  return { firstDue, nextDue, mandatory: year >= firstDue };
}

export function iteCheck(yearBuilt: number | undefined, now = new Date()): Check {
  if (!yearBuilt) {
    return { id: "ite", title: "Inspección técnica (ITE)", level: "unknown", detail: "El Catastro no indica el año de construcción.", source: "Catastro" };
  }
  const { firstDue, nextDue, mandatory } = iteDue(yearBuilt, now);
  const yearsLeft = nextDue - now.getFullYear();
  if (!mandatory) {
    return { id: "ite", title: "Inspección técnica (ITE)", level: "green", detail: `Edificio de ${yearBuilt}. La primera ITE obligatoria es en ${firstDue}.`, source: "Decret 67/2015 · año de Catastro" };
  }
  return {
    id: "ite",
    title: "Inspección técnica (ITE)",
    level: yearsLeft <= 2 ? "red" : "amber",
    detail: `Edificio de ${yearBuilt}: la ITE es obligatoria desde ${firstDue} y se renueva cada 10 años. Próxima fecha estimada: ${nextDue}.`,
    source: "Decret 67/2015 · año de Catastro",
    ask: "Pide el certificado de aptitud y el último informe ITE: el vendedor está obligado a entregarlos.",
  };
}

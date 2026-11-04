/*
 * Representación ante organismos públicos (puro: tiene tests).
 * Ley 39/2015, arts. 5 y 6: el interesado puede apoderar a un tercero en un registro electrónico de
 * apoderamientos y la Administración lo consulta de oficio.
 * - Represent@ (Consorci AOC): válido ante las administraciones catalanas (Ajuntament de Barcelona, Generalitat).
 * - REA (Administración General del Estado): válido ante la Dirección General del Catastro.
 */

export type Scope = "ibi" | "cedula" | "catastro";
export type Registry = "represent" | "rea" | "documento";

export const SCOPES: Record<Scope, { label: string; organism: string; registry: Registry; doc: string; sede: string; sedeLabel: string }> = {
  ibi: { label: "Recibo y datos del IBI", organism: "Ajuntament de Barcelona · Institut Municipal d'Hisenda", registry: "represent", doc: "ibi", sede: "https://ajuntament.barcelona.cat/hisenda/ca/canals-datencio/es-pot-fer-cada-tramit", sedeLabel: "Trámites del Institut Municipal d'Hisenda" },
  cedula: { label: "Duplicado de la cédula de habitabilidad", organism: "Generalitat de Catalunya · Agència de l'Habitatge", registry: "represent", doc: "cedula", sede: "https://habitatge.gencat.cat/", sedeLabel: "Agència de l'Habitatge de Catalunya" },
  catastro: { label: "Certificación catastral descriptiva y gráfica", organism: "Dirección General del Catastro", registry: "rea", doc: "otro", sede: "https://www.sedecatastro.gob.es/", sedeLabel: "Sede Electrónica del Catastro" },
};

export const REGISTRIES: Record<Registry, { label: string; url: string; covers: string; how: string }> = {
  represent: {
    label: "Represent@ (registro de apoderamientos de Cataluña)",
    url: "https://seuelectronica.ajuntament.barcelona.cat/ca/representacion",
    covers: "Ajuntament de Barcelona (IBI) y Generalitat (cédula de habitabilidad)",
    how: "Entra con idCAT Mòbil, Cl@ve o certificado digital y da de alta un apoderamiento a favor de la agencia para los trámites indicados.",
  },
  rea: {
    label: "REA (Registro Electrónico de Apoderamientos del Estado)",
    url: "https://sede.administracion.gob.es/PAG_Sede/ServiciosElectronicos/RegistroElectronicoDeApoderamientos.html",
    covers: "Catastro (certificación catastral)",
    how: "Entra con Cl@ve o certificado digital y da de alta un apoderamiento apud acta a favor de la agencia para los trámites del Catastro.",
  },
  documento: {
    label: "Autorización firmada",
    url: "https://ajuntament.barcelona.cat/hisenda/en/documents",
    covers: "Alternativa para el IBI si no puedes usar Represent@",
    how: "Descarga el formulario de autorización de representación del Institut Municipal d'Hisenda, fírmalo y súbelo aquí.",
  },
};

/** Registros que necesita el propietario para los trámites pedidos. */
export const registriesFor = (scopes: Scope[]): Registry[] => [...new Set(scopes.map((s) => SCOPES[s].registry))];

/** ¿El poder verificado cubre este trámite y sigue vigente? */
export function powerCovers(p: { status: string; scopes: string[]; expires_at: string | null } | null | undefined, scope: Scope, today = new Date()): boolean {
  if (!p || p.status !== "verificado" || !p.scopes.includes(scope)) return false;
  return !p.expires_at || new Date(p.expires_at) >= new Date(today.toISOString().slice(0, 10));
}

/** Mensaje al propietario con el enlace a las instrucciones. */
export function powerRequestMessage(input: { agency: string; legalName: string | null; taxId: string | null; owner?: string | null; address: string; scopes: Scope[]; link: string }): string {
  const lines = input.scopes.map((s) => `- ${SCOPES[s].label} (${SCOPES[s].organism})`);
  return [
    input.owner ? `Hola, ${input.owner.split(" ")[0]}:` : "Hola:",
    "",
    `Para no tener que pedirte más papeles de ${input.address}, podemos solicitarlos nosotros en tu nombre:`,
    "",
    ...lines,
    "",
    `Solo tienes que darnos tu autorización una vez en el registro oficial de apoderamientos, a favor de ${input.legalName ?? input.agency}${input.taxId ? ` (NIF ${input.taxId})` : ""}. Tardas unos minutos con tu idCAT Mòbil o Cl@ve. Aquí tienes los pasos y los datos ya preparados: ${input.link}`,
    "",
    "Puedes revocarla cuando quieras desde el mismo registro.",
    "",
    "Gracias,",
    input.agency,
  ].join("\n");
}

/** Plazos: un trámite presentado sin respuesta en 15 días, o un poder que caduca en 30 días. */
export function representationAlerts(input: { powers: { status: string; expires_at: string | null }[]; procedures: { kind: Scope; status: string; submitted_at: string | null }[] }, today = new Date()) {
  const out: { level: "amber" | "red"; code: string; text: string }[] = [];
  for (const p of input.procedures) {
    if (p.status === "presentado" && p.submitted_at && (today.getTime() - new Date(p.submitted_at).getTime()) / 86_400_000 > 15) out.push({ level: "amber", code: `tramite-${p.kind}`, text: `${SCOPES[p.kind].label}: presentado hace más de 15 días sin respuesta. Revisa el estado en la sede.` });
  }
  for (const p of input.powers) {
    if (p.status === "verificado" && p.expires_at) {
      const left = (new Date(p.expires_at).getTime() - today.getTime()) / 86_400_000;
      if (left < 0) out.push({ level: "red", code: "poder-caducado", text: `El poder de representación caducó el ${p.expires_at}.` });
      else if (left <= 30) out.push({ level: "amber", code: "poder-caduca", text: `El poder de representación caduca el ${p.expires_at}.` });
    }
  }
  return out;
}

/** Primera letra en minúscula, respetando siglas («Recibo y datos del IBI» → «recibo y datos del IBI»). */
export const lcFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

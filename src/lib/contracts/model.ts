/*
 * Contratos de alquiler y arras: datos, comprobaciones y plantillas (puro: tiene tests).
 * Las plantillas son BORRADORES pendientes de revisión por un abogado; la versión queda registrada
 * en cada contrato. El agente de IA redacta a partir de ellas y la agencia valida.
 */
import { REGIONS, type RegionId } from "@/lib/region";

export type ContractKind = "alquiler" | "arras";
export const TEMPLATE_VERSION = "2026-11-borrador";
export const TEMPLATE_REVIEWED = false; // pasa a true cuando el abogado apruebe las plantillas

export type Party = { contact_id: string; full_name: string; id_doc: string | null; address: string | null; email: string | null; phone: string | null };

export type RentalData = {
  arrendadores: string[]; arrendatarios: string[]; avalistas: string[];
  arrendador_persona_juridica: boolean;
  renta_mensual: number | null; dia_pago: number; inicio: string | null; duracion_anos: number;
  fianza_meses: number; garantia_adicional_meses: number;
  gastos_comunidad: "arrendador" | "arrendatario"; ibi: "arrendador" | "arrendatario";
  mobiliario: string; mascotas: boolean; obras_arrendatario: boolean;
  zona_tensionada: boolean; indice_referencia: number | null; gran_tenedor: boolean;
  condiciones_particulares: string;
};

export type DepositData = {
  vendedores: string[]; compradores: string[];
  precio: number | null; importe_arras: number | null; tipo_arras: "penitenciales" | "confirmatorias";
  fecha_limite_escritura: string | null; notaria: string;
  cargas_texto: string; cancelar_cargas: boolean;
  condiciones_particulares: string;
  complejidad: { herencia: boolean; proindiviso: boolean; menores: boolean; sociedad: boolean; no_residente: boolean; ocupado: boolean };
};

export type ContractData = RentalData | DepositData;

/** Datos del expediente que el contrato necesita. */
export type Facts = {
  address: string | null; ref_catastral: string | null; built_m2: number | null;
  cee_letter: string | null; cedula_ok: boolean;
  nota: { date: string | null; titulares: number | null; cargas: { tipo: string; importe: number | null; entidad: string | null }[]; reviewed?: boolean } | null;
  deudas_ok: boolean; ibi_ok: boolean; zona_tensionada: boolean;
  /** Comunidad del inmueble (del informe). Las plantillas están redactadas para Cataluña. */
  region?: RegionId | null;
};

export function defaultData(kind: ContractKind, facts: Facts, links: { role: string; contact_id: string }[]): ContractData {
  const ids = (role: string) => links.filter((l) => l.role === role).map((l) => l.contact_id);
  if (kind === "alquiler") return {
    arrendadores: ids("propietario"), arrendatarios: ids("inquilino"), avalistas: ids("avalista"), arrendador_persona_juridica: false,
    renta_mensual: null, dia_pago: 5, inicio: null, duracion_anos: 5, fianza_meses: 1, garantia_adicional_meses: 0,
    gastos_comunidad: "arrendador", ibi: "arrendador", mobiliario: "", mascotas: false, obras_arrendatario: false,
    zona_tensionada: facts.zona_tensionada, indice_referencia: null, gran_tenedor: false, condiciones_particulares: "",
  };
  const cargas = facts.nota?.cargas ?? [];
  return {
    vendedores: ids("propietario"), compradores: ids("comprador"), precio: null, importe_arras: null, tipo_arras: "penitenciales",
    fecha_limite_escritura: null, notaria: "", cargas_texto: cargas.map((c) => `${c.tipo}${c.entidad ? ` a favor de ${c.entidad}` : ""}${c.importe ? ` por ${c.importe.toLocaleString("es-ES")} €` : ""}`).join("; "),
    cancelar_cargas: cargas.length > 0, condiciones_particulares: "",
    complejidad: { herencia: false, proindiviso: false, menores: false, sociedad: false, no_residente: false, ocupado: false },
  };
}

export type Check = { level: "red" | "amber" | "green"; code: string; text: string };

const daysAgo = (d: string, today: Date) => Math.floor((today.getTime() - new Date(d).getTime()) / 86_400_000);
const missingPartyData = (p: Party) => [!p.full_name && "nombre", !p.id_doc && "DNI/NIE", !p.address && "domicilio"].filter(Boolean) as string[];

function partyChecks(label: string, ids: string[], parties: Map<string, Party>, min = 1): Check[] {
  const out: Check[] = [];
  if (ids.length < min) out.push({ level: "red", code: `partes-${label}`, text: `Falta ${label}: vincúlalo al inmueble en «Contactos del inmueble».` });
  for (const id of ids) {
    const p = parties.get(id);
    if (!p) { out.push({ level: "red", code: `parte-${id}`, text: `Un ${label} vinculado ya no existe en Contactos.` }); continue; }
    const miss = missingPartyData(p);
    if (miss.length) out.push({ level: "red", code: `parte-${id}`, text: `${p.full_name}: falta ${miss.join(", ")} (edítalo en Contactos).` });
  }
  return out;
}

/** Comprobaciones antes de redactar. Si hay alguna roja, no se genera el contrato. */
export function contractChecks(kind: ContractKind, data: ContractData, facts: Facts, parties: Map<string, Party>, today = new Date()): Check[] {
  const out: Check[] = [];
  if (!facts.ref_catastral) out.push({ level: "red", code: "rc", text: "El inmueble no tiene referencia catastral confirmada: genera su informe primero." });
  if (!facts.cee_letter) out.push({ level: "red", code: "cee", text: "Falta el certificado energético: es obligatorio para vender o alquilar." });
  if (facts.nota && facts.nota.reviewed === false) out.push({ level: "red", code: "nota-revision", text: "Confirma los datos que el lector extrajo de la nota simple (titulares y cargas) antes de usarlos en el contrato." });
  // Las cláusulas citan el Incasòl y el Código Civil de Cataluña: fuera de Cataluña no se redacta hasta adaptarlas.
  if (facts.region && facts.region !== "cataluna") out.push({ level: "red", code: "comunidad", text: `Las plantillas de contrato de Urbalens están redactadas para Cataluña (fianza en el Incasòl, derecho civil catalán). Para un inmueble en ${REGIONS[facts.region].name} todavía no podemos redactarlo: usa tu modelo habitual y revísalo con un profesional.` });
  else if (!facts.cedula_ok) out.push({ level: "red", code: "cedula", text: "Falta la cédula de habitabilidad vigente: en Cataluña se exige para alquilar o transmitir la vivienda (salvo excepciones que debe valorar un profesional)." });

  if (kind === "alquiler") {
    const d = data as RentalData;
    out.push(...partyChecks("arrendador", d.arrendadores, parties), ...partyChecks("arrendatario", d.arrendatarios, parties));
    if (d.avalistas.length) out.push(...partyChecks("avalista", d.avalistas, parties, 0));
    if (!d.renta_mensual || d.renta_mensual <= 0) out.push({ level: "red", code: "renta", text: "Indica la renta mensual." });
    if (!d.inicio) out.push({ level: "red", code: "inicio", text: "Indica la fecha de inicio del contrato." });
    const min = d.arrendador_persona_juridica ? 7 : 5;
    if (d.duracion_anos < 1) out.push({ level: "red", code: "duracion", text: "La duración debe ser de al menos un año." });
    else if (d.duracion_anos < min) out.push({ level: "amber", code: "duracion", text: `Pactar ${d.duracion_anos} año(s) es posible, pero el arrendatario puede prorrogar hasta ${min} años (LAU, ${d.arrendador_persona_juridica ? "arrendador persona jurídica" : "arrendador persona física"}).` });
    if (d.fianza_meses !== 1) out.push({ level: "red", code: "fianza", text: "La fianza legal de un alquiler de vivienda es de una mensualidad." });
    if (d.garantia_adicional_meses > 2) out.push({ level: "red", code: "garantia", text: "La garantía adicional no puede superar dos mensualidades de renta." });
    if (d.zona_tensionada) {
      if (d.indice_referencia && d.renta_mensual && d.renta_mensual > d.indice_referencia) {
        out.push({ level: d.gran_tenedor ? "red" : "amber", code: "indice", text: `La renta (${d.renta_mensual} €) supera el índice de referencia (${d.indice_referencia} €) en zona tensionada.${d.gran_tenedor ? " Para un gran tenedor no está permitido." : " Comprueba la renta del contrato anterior y los límites aplicables."}` });
      } else if (!d.indice_referencia) out.push({ level: "amber", code: "indice", text: "Zona tensionada: indica el índice de referencia de la vivienda para comprobar el límite de la renta." });
    }
    if (facts.nota?.titulares && d.arrendadores.length && facts.nota.titulares !== d.arrendadores.length) out.push({ level: "amber", code: "titulares", text: `La nota simple tiene ${facts.nota.titulares} titular(es) y el contrato ${d.arrendadores.length} arrendador(es): todos los titulares deben firmar o autorizar.` });
    if (!facts.nota) out.push({ level: "amber", code: "nota", text: "Sin nota simple: no se ha comprobado que el arrendador es el titular." });
  } else {
    const d = data as DepositData;
    out.push(...partyChecks("vendedor", d.vendedores, parties), ...partyChecks("comprador", d.compradores, parties));
    const cx = Object.entries(d.complejidad).filter(([, v]) => v).map(([k]) => ({ herencia: "herencia", proindiviso: "proindiviso", menores: "menores o personas con apoyos", sociedad: "sociedad", no_residente: "vendedor no residente", ocupado: "inmueble ocupado o arrendado" })[k]);
    if (cx.length) out.push({ level: "red", code: "complejo", text: `Caso que debe revisar un abogado antes de firmar arras: ${cx.join(", ")}.` });
    if (!d.precio || d.precio <= 0) out.push({ level: "red", code: "precio", text: "Indica el precio de compraventa." });
    if (!d.importe_arras || d.importe_arras <= 0) out.push({ level: "red", code: "arras", text: "Indica el importe de las arras." });
    else if (d.precio && d.importe_arras >= d.precio) out.push({ level: "red", code: "arras", text: "Las arras no pueden igualar o superar el precio." });
    else if (d.precio && d.importe_arras > d.precio * 0.2) out.push({ level: "amber", code: "arras", text: "Arras por encima del 20 % del precio: es poco habitual, confírmalo con las partes." });
    if (!d.fecha_limite_escritura) out.push({ level: "red", code: "plazo", text: "Indica la fecha límite para firmar la escritura." });
    else if (new Date(d.fecha_limite_escritura) <= today) out.push({ level: "red", code: "plazo", text: "La fecha límite de la escritura ya ha pasado." });
    if (!facts.nota) out.push({ level: "red", code: "nota", text: "Falta la nota simple: es imprescindible para conocer titularidad y cargas antes de las arras." });
    else {
      if (facts.nota.date && daysAgo(facts.nota.date, today) > 90) out.push({ level: "red", code: "nota", text: "La nota simple tiene más de 90 días: pide una actualizada." });
      if (facts.nota.titulares && d.vendedores.length && facts.nota.titulares !== d.vendedores.length) out.push({ level: "red", code: "titulares", text: `La nota simple tiene ${facts.nota.titulares} titular(es) y el contrato ${d.vendedores.length} vendedor(es): deben firmar todos los titulares.` });
      if (facts.nota.cargas.some((c) => /embargo|anotaci[oó]n preventiva|prohibici[oó]n/i.test(c.tipo))) out.push({ level: "red", code: "embargo", text: "La nota simple tiene embargos, anotaciones o prohibiciones de disponer: debe revisarlo un abogado." });
      if (facts.nota.cargas.length && !d.cancelar_cargas) out.push({ level: "amber", code: "cargas", text: "Hay cargas en la nota simple y el contrato no prevé su cancelación: el comprador las asumiría." });
    }
    if (!facts.deudas_ok) out.push({ level: "amber", code: "deudas", text: "Falta el certificado de deudas con la comunidad: lo pedirá el notario." });
    if (!facts.ibi_ok) out.push({ level: "amber", code: "ibi", text: "Falta el último recibo del IBI." });
  }
  return out;
}

export const canGenerate = (checks: Check[]) => !checks.some((c) => c.level === "red");

/** Puntos que la persona debe confirmar antes de validar. */
export function validationChecklist(kind: ContractKind): { id: string; text: string }[] {
  const common = [
    { id: "identidad", text: "He comprobado la identidad de todas las partes con su documento original." },
    { id: "datos", text: "He revisado nombres, documentos, domicilios, importes y fechas del contrato." },
    { id: "pendientes", text: "No queda ningún [PENDIENTE] en el texto." },
    { id: "plantilla", text: TEMPLATE_REVIEWED ? "El contrato usa la plantilla revisada por el abogado." : "Sé que la plantilla está pendiente de revisión legal y que el contrato debe revisarlo un profesional antes de firmarlo." },
  ];
  return kind === "alquiler"
    ? [...common, { id: "renta", text: "La renta cumple los límites aplicables (zona tensionada, índice de referencia, contrato anterior)." }, { id: "fianza", text: "Sé que la fianza debe depositarse en el Incasòl en el plazo legal." }]
    : [...common, { id: "cargas", text: "He revisado la nota simple: titularidad, cargas y su tratamiento en el contrato." }, { id: "arras", text: "Las partes entienden el tipo de arras y sus consecuencias si una no cumple." }];
}

/* ------------------------------ Plantillas ------------------------------ */

export type Clause = { id: string; title: string; mandatory: boolean; text: string };

/** Cláusulas del contrato de alquiler de vivienda habitual (LAU). */
export const RENTAL_CLAUSES: Clause[] = [
  { id: "objeto", title: "PRIMERA. OBJETO", mandatory: true, text: "El arrendador arrienda al arrendatario la vivienda situada en {{direccion}}, con referencia catastral {{ref_catastral}} y {{superficie}} m² construidos según el Catastro, para su uso como vivienda habitual y permanente del arrendatario y su familia. La vivienda dispone de certificado de eficiencia energética con calificación {{cee}} y de cédula de habitabilidad vigente." },
  { id: "duracion", title: "SEGUNDA. DURACIÓN", mandatory: true, text: "El contrato entra en vigor el {{inicio}} y tiene una duración de {{duracion}} año(s). Llegado su vencimiento se prorrogará en los términos de los artículos 9 y 10 de la Ley de Arrendamientos Urbanos." },
  { id: "renta", title: "TERCERA. RENTA", mandatory: true, text: "La renta es de {{renta}} euros mensuales, que el arrendatario pagará por mensualidades anticipadas dentro de los {{dia_pago}} primeros días de cada mes mediante transferencia a la cuenta que indique el arrendador." },
  { id: "actualizacion", title: "CUARTA. ACTUALIZACIÓN DE LA RENTA", mandatory: true, text: "La renta se actualizará anualmente, en la fecha en que se cumpla cada año de vigencia, conforme al índice de referencia aplicable a los contratos de arrendamiento de vivienda y con los límites que establezca la normativa vigente." },
  { id: "gastos", title: "QUINTA. GASTOS Y SUMINISTROS", mandatory: true, text: "Los gastos de comunidad serán a cargo del {{gastos_comunidad}} y el Impuesto sobre Bienes Inmuebles a cargo del {{ibi}}. Los suministros con contador individual serán a cargo del arrendatario. Los gastos de gestión inmobiliaria y de formalización del contrato son a cargo del arrendador." },
  { id: "fianza", title: "SEXTA. FIANZA Y GARANTÍAS", mandatory: true, text: "El arrendatario entrega en este acto {{fianza}} euros en concepto de fianza legal, equivalente a una mensualidad de renta, que el arrendador depositará en el Institut Català del Sòl (Incasòl) en el plazo legal. {{garantia}}" },
  { id: "conservacion", title: "SÉPTIMA. CONSERVACIÓN Y OBRAS", mandatory: true, text: "El arrendador realizará las reparaciones necesarias para conservar la vivienda en condiciones de habitabilidad, salvo los deterioros imputables al arrendatario. Las pequeñas reparaciones por el desgaste del uso ordinario serán a cargo del arrendatario. {{obras}}" },
  { id: "desistimiento", title: "OCTAVA. DESISTIMIENTO", mandatory: true, text: "El arrendatario podrá desistir del contrato una vez transcurridos al menos seis meses, comunicándolo al arrendador con al menos treinta días de antelación." },
  { id: "estado", title: "NOVENA. ESTADO DE LA VIVIENDA E INVENTARIO", mandatory: true, text: "El arrendatario recibe la vivienda en buen estado. {{mobiliario}}" },
  { id: "datos", title: "DÉCIMA. PROTECCIÓN DE DATOS", mandatory: true, text: "Los datos personales de las partes se tratarán para la formalización y ejecución de este contrato y el cumplimiento de obligaciones legales, conforme al Reglamento (UE) 2016/679 y la Ley Orgánica 3/2018. Las partes pueden ejercer sus derechos ante la agencia intermediaria." },
  { id: "notificaciones", title: "UNDÉCIMA. NOTIFICACIONES", mandatory: true, text: "Las partes designan como domicilios a efectos de notificaciones los que constan en el encabezamiento y los correos electrónicos facilitados." },
  { id: "legislacion", title: "DUODÉCIMA. LEGISLACIÓN Y JURISDICCIÓN", mandatory: true, text: "Este contrato se rige por la Ley 29/1994 de Arrendamientos Urbanos y, en lo no previsto, por la normativa civil aplicable en Cataluña. Las partes se someten a los juzgados y tribunales del lugar donde radica la vivienda." },
];
export const RENTAL_OPTIONAL: Clause[] = [
  { id: "mascotas", title: "CLÁUSULA ADICIONAL. ANIMALES DE COMPAÑÍA", mandatory: false, text: "Se autoriza la tenencia de animales de compañía, siendo el arrendatario responsable de los daños que causen." },
  { id: "aval", title: "CLÁUSULA ADICIONAL. AVAL", mandatory: false, text: "{{avalistas}} se constituye(n) en fiador(es) solidario(s) del arrendatario respecto de las obligaciones de este contrato, con renuncia a los beneficios de orden, excusión y división." },
  { id: "particulares", title: "CONDICIONES PARTICULARES", mandatory: false, text: "{{condiciones_particulares}}" },
];

/** Cláusulas del contrato de arras. */
export const DEPOSIT_CLAUSES: Clause[] = [
  { id: "objeto", title: "PRIMERA. OBJETO", mandatory: true, text: "La parte vendedora se compromete a vender y la parte compradora a comprar la vivienda situada en {{direccion}}, con referencia catastral {{ref_catastral}} y {{superficie}} m² construidos según el Catastro, con certificado de eficiencia energética de calificación {{cee}}." },
  { id: "titularidad", title: "SEGUNDA. TITULARIDAD Y CARGAS", mandatory: true, text: "La parte vendedora manifiesta ser titular de la vivienda según la nota simple del Registro de la Propiedad aportada. {{cargas}}" },
  { id: "precio", title: "TERCERA. PRECIO", mandatory: true, text: "El precio de la compraventa es de {{precio}} euros. De este importe se descuentan las arras entregadas en este acto; el resto, {{resto}} euros, se pagará en el momento de otorgar la escritura pública." },
  { id: "arras", title: "CUARTA. ARRAS", mandatory: true, text: "La parte compradora entrega en este acto {{arras}} euros en concepto de arras {{tipo_arras}}. {{efecto_arras}}" },
  { id: "escritura", title: "QUINTA. ESCRITURA PÚBLICA", mandatory: true, text: "La escritura de compraventa se otorgará como máximo el {{fecha_limite}} ante el notario {{notaria}}. La vivienda se entregará libre de ocupantes y al corriente de pago de gastos de comunidad e impuestos en el momento de la escritura." },
  { id: "gastos", title: "SEXTA. GASTOS E IMPUESTOS", mandatory: true, text: "Los gastos e impuestos derivados de la compraventa se pagarán según la ley. El Impuesto sobre Bienes Inmuebles del año en curso se prorrateará entre las partes según el tiempo de titularidad." },
  { id: "documentacion", title: "SÉPTIMA. DOCUMENTACIÓN", mandatory: true, text: "La parte vendedora entregará en la escritura el certificado de eficiencia energética, la cédula de habitabilidad, el certificado de deudas con la comunidad y el último recibo del IBI." },
  { id: "datos", title: "OCTAVA. PROTECCIÓN DE DATOS", mandatory: true, text: "Los datos personales de las partes se tratarán para la formalización y ejecución de este contrato y el cumplimiento de obligaciones legales, conforme al Reglamento (UE) 2016/679 y la Ley Orgánica 3/2018." },
  { id: "legislacion", title: "NOVENA. LEGISLACIÓN Y JURISDICCIÓN", mandatory: true, text: "Este contrato se rige por el Código Civil de Cataluña y, en su defecto, por la normativa civil aplicable. Las partes se someten a los juzgados y tribunales del lugar donde radica la vivienda." },
];
export const DEPOSIT_OPTIONAL: Clause[] = [
  { id: "particulares", title: "CONDICIONES PARTICULARES", mandatory: false, text: "{{condiciones_particulares}}" },
];

export const mandatoryTitles = (kind: ContractKind) => (kind === "alquiler" ? RENTAL_CLAUSES : DEPOSIT_CLAUSES).filter((c) => c.mandatory).map((c) => c.title);

/** Cláusulas obligatorias que faltan en el texto redactado (control de calidad del agente). */
export const missingClauses = (kind: ContractKind, body: string) => mandatoryTitles(kind).filter((t) => !body.includes(t));
export const pendingMarks = (body: string) => (body.match(/\[PENDIENTE[^\]]*\]/g) ?? []).length;

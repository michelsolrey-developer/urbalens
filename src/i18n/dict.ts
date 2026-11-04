/**
 * Traducción de textos que se generan en la lógica del servidor (errores, avisos y textos guardados
 * por el sistema) y llegan a la interfaz ya escritos en español. Frases exactas y plantillas.
 * Lo que no esté aquí se muestra tal cual.
 */
import type { Lang } from "./core";
import { CONTENT_EXACT, CONTENT_PATTERNS } from "./dict-content";
import { ACTION_EXACT, ACTION_PATTERNS, ACTIVITY_EXACT, ACTIVITY_PATTERNS, API_EXACT, API_PATTERNS, PANEL_EXACT, PANEL_MORE, PANEL_PATTERNS, VERIFY_EXACT, VERIFY_PATTERNS } from "./dict-panel";

const EXACT: Record<string, string> = {
  "Esta es una cuenta de agencia. Los informes de particulares se crean con otro email; desde el panel puedes generar los de tu cartera.": "This is an agency account. Reports for individuals need a different email; from the dashboard you can generate the ones for your portfolio.",
  "Esta es una cuenta de particular. Para usar la plataforma de agencias, entra con otro email.": "This is an individual account. To use the agency platform, log in with a different email.",
  "La prueba gratuita de tu agencia ha terminado: el panel está en solo lectura. Elige un plan para seguir trabajando.": "Your agency's free trial has ended: the dashboard is read-only. Choose a plan to keep working.",
  "Completa la razón social y el NIF de la agencia en «Marca e integración»: el propietario los necesita para apoderaros.": "Fill in the agency's legal name and tax ID in «Brand and integration»: the owner needs them to authorise you.",
  "Contacto no encontrado.": "Contact not found.",
  "El agente no ha devuelto un resultado válido. Vuelve a intentarlo.": "The agent didn't return a valid result. Please try again.",
  "El agente no ha podido completar esta tarea. Revisa los datos e inténtalo de nuevo.": "The agent couldn't complete this task. Check the details and try again.",
  "El agente no ha podido leer este archivo.": "The agent couldn't read this file.",
  "El contacto no existe en la agencia.": "That contact doesn't exist in the agency.",
  "El contacto o el inmueble no son de la agencia.": "The contact or the property doesn't belong to the agency.",
  "El contacto, el inmueble o la oportunidad no son de la agencia.": "The contact, property or opportunity doesn't belong to the agency.",
  "El contrato está validado: vuelve a borrador para cambiarlo.": "The contract has been approved: move it back to draft to change it.",
  "El contrato está validado: vuelve a borrador para editarlo.": "The contract has been approved: move it back to draft to edit it.",
  "El contrato está validado: vuelve a borrador para regenerarlo.": "The contract has been approved: move it back to draft to regenerate it.",
  "El feed debe ser una dirección https.": "The feed must be an https address.",
  "El feed es demasiado grande (más de 20 MB).": "The feed is too large (over 20 MB).",
  "El inmueble no es de la agencia.": "The property doesn't belong to the agency.",
  "Elige al menos un trámite.": "Choose at least one procedure.",
  "Esa referencia no corresponde a la finca encontrada.": "That reference doesn't match the building found.",
  "Escribe el nombre del contacto.": "Enter the contact's name.",
  "Este contacto es parte de un contrato validado: sus datos deben conservarse mientras duren las obligaciones legales. Puedes limitar su uso anotándolo en el contacto.": "This contact is a party to an approved contract: their data must be kept while the legal obligations last. You can restrict its use by noting it on the contact.",
  "Este enlace ya no está activo.": "This link is no longer active.",
  "Este inmueble aún no tiene informe.": "This property doesn't have a report yet.",
  "Falta el contacto.": "The contact is missing.",
  "Genera el contrato antes de validarlo.": "Generate the contract before approving it.",
  "Han aparecido comprobaciones en rojo desde que se generó: revísalas.": "Red checks have appeared since it was generated: review them.",
  "Hay comprobaciones en rojo: resuélvelas antes de redactar el contrato.": "There are red checks: resolve them before drafting the contract.",
  "Indica dónde has otorgado la autorización.": "Say where you granted the authorisation.",
  "Informe no encontrado.": "Report not found.",
  "Inmueble no encontrado.": "Property not found.",
  "La respuesta se ha cortado.": "The answer was cut off.",
  "La subida no se completó. Vuelve a subir el archivo.": "The upload didn't finish. Upload the file again.",
  "Marca todos los puntos de la revisión para validar.": "Tick every review item to approve.",
  "No encontramos el archivo subido.": "We couldn't find the uploaded file.",
  "No hay una autorización verificada y vigente para este trámite.": "There is no verified, valid authorisation for this procedure.",
  "No hemos encontrado inmuebles en el feed. Comprueba que es la exportación XML del CRM.": "We found no properties in the feed. Check it's the CRM's XML export.",
  "No se ha podido preparar la subida. Vuelve a intentarlo.": "We couldn't prepare the upload. Please try again.",
  "Oportunidad no encontrada.": "Opportunity not found.",
  "Quedan datos [PENDIENTE] en el texto.": "There are still [PENDING] fields in the text.",
  "Solo se puede marcar como firmado un contrato validado.": "Only an approved contract can be marked as signed.",
  "Trámite no encontrado.": "Procedure not found.",
  "Valida primero la referencia catastral de la vivienda.": "Confirm the home's cadastral reference first.",
  "Vincula la nota a un contacto, un inmueble o una oportunidad.": "Link the note to a contact, a property or an opportunity.",
  "Ya hay un trámite en curso de este tipo.": "There is already a procedure of this type in progress.",
  "sin datos": "no data",
  "Algo ha fallado. Vuelve a intentarlo.": "Something went wrong. Please try again.",
  "Algo ha fallado.": "Something went wrong.",
  "Inicia sesión.": "Please log in.",
  "Tu usuario no pertenece a ninguna agencia.": "Your user doesn't belong to any agency.",
  "Conversación no encontrada.": "Conversation not found.",
  "Propuesta no encontrada.": "Proposal not found.",
  "Petición no válida.": "Invalid request.",
  "No se pudo guardar.": "Couldn't save.",
  "Guardado.": "Saved.",
  "Etapa no válida.": "Invalid stage.",
  "No se pudo mover la oportunidad.": "Couldn't move the opportunity.",
  "Escribe la nota.": "Write the note.",
  "Nota guardada.": "Note saved.",
  "Tipo no válido.": "Invalid type.",
  "La respuesta se ha cortado. Vuelve a preguntar.": "The answer was cut off. Please ask again.",
  // Alquiler
  "Desde 2026 los alquileres de temporada en zona tensionada también están limitados al índice. Si vas a vivir ahí de forma habitual, el contrato de temporada no debería usarse.": "Since 2026 seasonal lets in rent-controlled areas are also capped by the index. If you're going to live there as your main home, a seasonal contract shouldn't be used.",
  "Si el propietario tiene 5 o más viviendas se aplica el índice; si es pequeño propietario, la renta del contrato anterior. Pregúntalo antes de firmar.": "If the landlord owns 5 or more homes the index applies; for a small landlord, the previous contract's rent. Ask before you sign.",
  "Para un pequeño propietario el límite es la renta anterior. Sin ese dato mostramos el índice como referencia.": "For a small landlord the cap is the previous rent. Without that figure we show the index as a reference.",
  "La actualización anual máxima en 2026 es del 2,14%, y solo si el contrato la prevé.": "The maximum annual increase in 2026 is 2.14%, and only if the contract provides for it.",
  "valor ilustrativo (pendiente del índice oficial)": "illustrative value (official index pending)",
  // Coste de vivir
  "Valor catastral estimado (19% del precio). Sube el recibo del IBI para el dato exacto.": "Estimated cadastral value (19% of the price). Upload the property tax bill for the exact figure.",
  "Consumo energético estimado en 150 kWh/m²·año. Sube el certificado para afinarlo.": "Energy use estimated at 150 kWh/m²·year. Upload the certificate to refine it.",
  "Comunidad estimada en 60 €/mes.": "Service charges estimated at €60/month.",
};

const PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Revisa los datos: (.*)$/, (m) => `Check the details: ${m[1]}`],
  [/^Entrada no válida: (.*)$/, (m) => `Invalid input: ${m[1]}`],
  [/^Ya existe un contacto con ese email o teléfono: (.*)\. Ábrelo o confirma que es otra persona\.$/, (m) => `A contact with that email or phone already exists: ${m[1]}. Open it or confirm it's a different person.`],
  [/^Ya existe un contacto con ese email o teléfono: (.*)\. Elígelo en la lista o confirma que es otra persona\.$/, (m) => `A contact with that email or phone already exists: ${m[1]}. Choose it from the list or confirm it's a different person.`],
];

const UNIT_PART: [RegExp, string][] = [
  [/^Escalera (.+)$/, "Staircase $1"], [/^Planta (.+)$/, "Floor $1"], [/^Puerta (.+)$/, "Door $1"], [/^Sótano (.+)$/, "Basement $1"],
  [/^Bajos$/, "Ground floor"], [/^Principal$/, "Principal floor"], [/^Entresuelo$/, "Mezzanine"], [/^Ático$/, "Penthouse"], [/^Sobreático$/, "Upper penthouse"], [/^Semisótano$/, "Lower ground floor"], [/^Sótano$/, "Basement"],
];
const USES: Record<string, string> = { Residencial: "Residential", Comercial: "Commercial", Oficinas: "Offices", Industrial: "Industrial", "Almacén-Estacionamiento": "Storage/parking", "Almacén - Estacionamiento": "Storage/parking", Cultural: "Cultural", "Ocio y Hostelería": "Leisure and hospitality", Sanidad: "Healthcare", Religioso: "Religious", "Suelo sin edificar": "Undeveloped land" };

/** «Escalera 1 · Planta 3 · Puerta 2» (Catastro) en inglés. */
export function trUnit(label: string, lang: Lang): string {
  if (lang === "es") return label;
  if (label === "Inmueble único de la finca") return "Single unit in the building";
  return label.split(" · ").map((p) => { for (const [re, to] of UNIT_PART) if (re.test(p)) return p.replace(re, to); return p; }).join(" · ");
}
/** Uso catastral en inglés. */
export const trUse = (use: string | null | undefined, lang: Lang) => (use && lang === "en" ? USES[use] ?? use : use ?? "");

Object.assign(EXACT, CONTENT_EXACT, PANEL_EXACT, ACTION_EXACT, PANEL_MORE, API_EXACT, ACTIVITY_EXACT, VERIFY_EXACT);
PATTERNS.push(...CONTENT_PATTERNS, ...ACTION_PATTERNS, ...PANEL_PATTERNS, ...API_PATTERNS, ...ACTIVITY_PATTERNS, ...VERIFY_PATTERNS);

/** Traduce un texto generado por el servidor; si no se conoce, lo devuelve igual. */
export function tr(text: string | null | undefined, lang: Lang): string {
  const s = text ?? "";
  if (lang === "es" || !s) return s;
  if (EXACT[s]) return EXACT[s];
  for (const [re, f] of PATTERNS) { const m = s.match(re); if (m) return f(m); }
  return s;
}

/** Traduce un texto de varias frases conocidas (p. ej. los motivos de un rechazo), frase a frase. */
export function trSentences(text: string | null | undefined, lang: Lang): string {
  const s = text ?? "";
  if (lang === "es" || !s) return s;
  const whole = tr(s, lang);
  if (whole !== s) return whole;
  return s.split(/(?<=\.)\s+(?=[A-ZÁÉÍÓÚÑ«])/).map((x) => tr(x, lang)).join(" ");
}

/** Para ampliar el diccionario desde otros módulos (textos de alertas, actividad…). */
export function extendDict(exact: Record<string, string>, patterns: [RegExp, (m: RegExpMatchArray) => string][] = []) {
  Object.assign(EXACT, exact);
  PATTERNS.push(...patterns);
}

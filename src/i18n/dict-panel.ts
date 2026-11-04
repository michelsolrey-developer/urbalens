import { DOC_EN } from "./dict-content";

/** Etiquetas fijas del panel que se calculan en la lógica (analítica, etapas, meses) y su versión en inglés. */
export const PANEL_EXACT: Record<string, string> = {
  // Meses abreviados (solo los que cambian)
  Ene: "Jan", Abr: "Apr", Ago: "Aug", Dic: "Dec",
  // Etapas
  Nuevo: "New", Contactado: "Contacted", Visita: "Viewing", Oferta: "Offer", Ganado: "Won", Perdido: "Lost",
  // Antigüedad
  "≤ 1 semana": "≤ 1 week", "≤ 1 sem.": "≤ 1 wk", "1–4 semanas": "1–4 weeks", "1–4 sem.": "1–4 wk", "1–3 meses": "1–3 months", "1–3 m": "1–3 mo", "3+ meses": "3+ months", "3+ m": "3+ mo",
  // Clientes
  Compradores: "Buyers", Propietarios: "Owners", Inquilinos: "Tenants", Otros: "Others",
  // Motivos de pérdida
  "Sin motivo anotado": "No reason recorded", "Otros motivos": "Other reasons",
  // Trabajo de la IA
  "Informes de inmueble": "Property reports", "Documentos leídos": "Documents read", "Fotos descritas": "Photos described", "Anuncios redactados": "Listings written",
  "Contratos redactados": "Contracts drafted", "Peticiones de documentación": "Document requests", "Trámites preparados": "Procedures prepared",
  // Otros
  "Ver oportunidades": "See opportunities", Abrir: "Open",
  Inmueble: "Property", Venta: "Sale", Alquiler: "Rental", Otro: "Other", "Informe o certificado ITE": "Building inspection report or certificate",
};

/** Mensajes de las acciones del panel (errores y confirmaciones). */
export const ACTION_EXACT: Record<string, string> = {
  "Escribe el nombre de la agencia.": "Enter the agency's name.",
  "El color debe ser un hexadecimal como #0F5B57.": "The colour must be a hex value like #0F5B57.",
  "Email de contacto no válido.": "Invalid contact email.",
  "No se pudo crear la agencia.": "Couldn't create the agency.",
  "Solo los administradores pueden cambiar la marca.": "Only admins can change the branding.",
  "Escribe la dirección (calle y número) o la referencia catastral.": "Enter the address (street and number) or the cadastral reference.",
  "No se pudo añadir el inmueble.": "Couldn't add the property.",
  "Ese inmueble ya está en tu cartera (misma referencia catastral). Búscalo en Inmuebles.": "That property is already in your portfolio (same cadastral reference). Find it in Properties.",
  "Pega el contenido del CSV o elige un archivo.": "Paste the CSV content or choose a file.",
  "No encontramos columnas de dirección ni de referencia catastral. Revisa las cabeceras.": "We found no address or cadastral reference columns. Check the headers.",
  "No hay filas válidas.": "There are no valid rows.",
  "Importa como máximo 500 inmuebles por vez.": "Import at most 500 properties at a time.",
  "Tipo de documento no válido.": "Invalid document type.",
  "Pega al menos un párrafo del documento.": "Paste at least one paragraph of the document.",
  "El texto es demasiado largo (máx. 80.000 caracteres).": "The text is too long (max. 80,000 characters).",
  "No hemos podido leer el documento. Vuelve a intentarlo.": "We couldn't read the document. Please try again.",
  "El comentario es demasiado largo (máx. 2.000 caracteres).": "The comment is too long (max. 2,000 characters).",
  "No se pudo crear el enlace.": "Couldn't create the link.",
  "Solo los administradores pueden invitar.": "Only admins can invite.",
  "Email no válido.": "Invalid email.",
  "Invitación creada. Envía este enlace al agente:": "Invitation created. Send this link to the agent:",
  "Solo los administradores pueden crear claves.": "Only admins can create keys.",
  "No se pudo crear el contacto.": "Couldn't create the contact.",
  "Solo los administradores pueden suprimir contactos.": "Only admins can delete contacts.",
  "No se pudo crear la oportunidad.": "Couldn't create the opportunity.",
  "Escribe la nota.": "Write the note.",
  "No se pudo guardar.": "Couldn't save.",
  "No hay filas con nombre. Revisa que la primera fila tenga las cabeceras (nombre, email, teléfono…).": "There are no rows with a name. Check that the first row has the headers (name, email, phone…).",
  "Solo los administradores pueden conectar el CRM.": "Only admins can connect the CRM.",
  "Etapa no válida.": "Invalid stage.",
  "No se pudo mover la oportunidad.": "Couldn't move the opportunity.",
  "Tipo no válido.": "Invalid type.",
  "No se pudo crear la autorización.": "Couldn't create the authorisation.",
  "Autorización preparada: envía el mensaje al propietario.": "Authorisation ready: send the message to the owner.",
  "Autorización no encontrada.": "Authorisation not found.",
  "Estado no válido.": "Invalid status.",
  "Autorización verificada: ya puedes preparar los trámites.": "Authorisation verified: you can now prepare the procedures.",
  "Guardado.": "Saved.",
  "Trámite presentado.": "Procedure filed.",
  "Recibido. Sube el documento en «Documentos» y la IA lo añadirá al expediente.": "Received. Upload the document in «Documents» and the AI will add it to the file.",
  "Escribe la razón social.": "Enter the legal name.",
  "El NIF no parece válido.": "The tax ID doesn't look valid.",
  "Solo los administradores pueden cambiar los datos legales.": "Only admins can change the legal details.",
  "Datos guardados. Ya puedes pedir al agente que redacte el contrato.": "Details saved. You can now ask the agent to draft the contract.",
  "Texto guardado. Vuelve a marcar la revisión para validar.": "Text saved. Tick the review again to validate.",
};

export const ACTION_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Ya existe un contacto con ese email o teléfono: (.*)\. Ábrelo o confirma que es otra persona\.$/, (m) => `A contact with that email or phone already exists: ${m[1]}. Open it or confirm it's a different person.`],
  [/^Ya existe un contacto con ese email o teléfono: (.*)\. Elígelo en la lista o confirma que es otra persona\.$/, (m) => `A contact with that email or phone already exists: ${m[1]}. Pick it from the list or confirm it's a different person.`],
  [/^Feed leído: (\d+) inmuebles, (\d+) dados de alta o actualizados(?:, (\d+) ya estaban \(misma referencia catastral\))?\. Generando informes…$/, (m) => `Feed read: ${m[1]} properties, ${m[2]} added or updated${m[3] ? `, ${m[3]} were already there (same cadastral reference)` : ""}. Generating reports…`],
  [/^(.+) añadido(?:; caduca el (.+))?\.$/, (m) => `${DOC_EN[m[1]] ?? m[1]} added${m[2] ? `; expires on ${m[2]}` : ""}.`],
  [/^Datos guardados\. Quedan (\d+) comprobación\(es\) en rojo\.$/, (m) => `Details saved. ${m[1]} check(s) still red.`],
];

/** Roles de contacto, revisiones pendientes y estados de contrato. */
export const PANEL_MORE: Record<string, string> = {
  Propietario: "Owner", Comprador: "Buyer", Inquilino: "Tenant", Avalista: "Guarantor", "Administrador de fincas": "Property manager",
  "Anuncio preparado: revísalo y apruébalo": "Listing ready: review and approve it",
  "Contrato de arras redactado: revísalo y valídalo": "Deposit contract drafted: review and validate it",
  "Contrato de alquiler redactado: revísalo y valídalo": "Lease drafted: review and validate it",
  "Documentación completa recopilada": "All documents collected", "Documentación revisada": "Documents reviewed",
  "Anuncio preparado y aprobado": "Listing prepared and approved", "Anuncio preparado en castellano, catalán e inglés": "Listing prepared in Spanish, Catalan and English",
  "Contrato firmado": "Contract signed", "Contrato redactado y validado": "Contract drafted and validated", "Contrato anulado": "Contract cancelled", "Contrato redactado por el agente": "Contract drafted by the agent",
  "Informe del inmueble generado con fuentes oficiales": "Property report generated from official sources", "Inmueble importado desde el CRM": "Property imported from the CRM",
  "Trámites ante organismos públicos actualizados": "Procedures with public bodies updated", "Autorización de representación verificada": "Representation authorisation verified", "Autorización de representación en curso": "Representation authorisation in progress",
  "El archivo está vacío.": "The file is empty.", "El archivo supera el límite de subida del almacén.": "The file exceeds the storage upload limit.", "No se ha podido subir el archivo.": "Couldn't upload the file.", "Algo ha fallado.": "Something went wrong.",
  borrador: "draft", validado: "validated", firmado: "signed", anulado: "cancelled",
};
const pl = (n: string, w: string) => `${n} ${w}${n === "1" ? "" : "s"}`;
export const PANEL_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Documentación recopilada: (\d+) documentos? leídos?$/, (m) => `Documents collected: ${pl(m[1], "document")} read`],
  [/^Multimedia añadida: (.+)$/, (m) => `Media added: ${m[1].replace(/(\d+) fotos?/, (_, n) => pl(n, "photo")).replace(/(\d+) vídeos?/, (_, n) => pl(n, "video")).replace(/(\d+) archivos?/, (_, n) => pl(n, "file"))}`],
  [/^CRM actualizado: (\d+) cambios?$/, (m) => `CRM updated: ${pl(m[1], "change")}`],
  [/^«(.+)» es un tipo de archivo que no se puede subir\.$/, (m) => `«${m[1]}» is a file type that can't be uploaded.`],
  [/^«(.+)» ocupa ([\d.]+) MB: el máximo es (\d+) MB por (vídeo|archivo)\.$/, (m) => `«${m[1]}» is ${m[2]} MB: the maximum is ${m[3]} MB per ${m[4] === "vídeo" ? "video" : "file"}.`],
  [/^(.+): confirma los datos extraídos$/, (m) => `${DOC_EN[m[1]] ?? m[1]}: confirm the extracted data`],
];

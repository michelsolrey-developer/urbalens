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
  // Avisos
  "Ajustes de avisos guardados.": "Alert settings saved.",
  "No se han podido guardar los ajustes. Inténtalo de nuevo.": "The settings couldn't be saved. Please try again.",
  "Así te llegarán los avisos de tu cartera.": "This is how your portfolio alerts will reach you.",
  "Documento rechazado": "Document rejected", "Visita de hoy": "Today's viewing", "Tarea de hoy": "Today's task",
  // Vista general · agentes
  "Anuncio listo para revisar": "Listing ready for review",
  "Redactado en castellano, catalán e inglés con los datos del expediente.": "Written in Spanish, Catalan and English from the property file.",
  "Agente de anuncios": "Listing agent", "Agente de contratos": "Contracts agent", "Agente de documentos": "Documents agent",
  "Contrato de arras redactado": "Deposit contract drafted", "Contrato de alquiler redactado": "Lease drafted",
  "Revisa el texto y las comprobaciones antes de validarlo.": "Review the text and the checks before validating it.",
  "Tiene datos personales: confirma lo que ha extraído la IA antes de usarlo.": "It contains personal data: confirm what the AI extracted before using it.",
  "Revisar y validar": "Review and validate", "Confirmar datos": "Confirm data", "Pedir el correcto": "Request the right one",
  "Agente trabajando…": "Agent working…", "Generando el informe…": "Generating the report…", "Informe en cola…": "Report queued…",
  "Leyendo los documentos subidos y comprobándolos con el expediente": "Reading the uploaded documents and checking them against the file",
  "Consultando el Catastro y las fuentes oficiales": "Querying the Cadastre and official sources",
  "Empezará en cuanto termine el anterior": "It will start as soon as the previous one finishes",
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
  [/^([^:,]+): datos por confirmar$/, (m) => `${DOC_EN[m[1]] ?? m[1]}: data to confirm`],
  [/^([^:,]+) rechazado$/, (m) => `${DOC_EN[m[1]] ?? m[1]} rejected`],
  [/^(Visita|Tarea) a las (\d{2}:\d{2})(?: · (.+))?$/s, (m) => `${m[1] === "Visita" ? "Viewing" : "Task"} at ${m[2]}${m[3] ? ` · ${m[3]}` : ""}`],
  [/^Documentación recopilada: (\d+) documentos? leídos?$/, (m) => `Documents collected: ${pl(m[1], "document")} read`],
  [/^Multimedia: (\d+) archivos? borrados?$/, (m) => `Media: ${pl(m[1], "file")} deleted`],
  [/^Documentación(?: recopilada)?: (.+)$/, (m) => `Documents${/leíd/.test(m[1]) ? " collected" : ""}: ${m[1].replace(/(\d+) documentos? leídos?/, (_, n) => `${pl(n, "document")} read`).replace(/(\d+) rechazados?/, (_, n) => `${n} rejected`).replace(/(\d+) archivos? borrados?/, (_, n) => `${pl(n, "file")} deleted`)}`],
  [/^Multimedia añadida: (.+)$/, (m) => `Media added: ${m[1].replace(/(\d+) fotos?/, (_, n) => pl(n, "photo")).replace(/(\d+) vídeos?/, (_, n) => pl(n, "video")).replace(/(\d+) archivos? borrados?/, (_, n) => `${pl(n, "file")} deleted`).replace(/(\d+) archivos?(?! deleted)/, (_, n) => pl(n, "file"))}`],
  [/^CRM actualizado: (\d+) cambios?$/, (m) => `CRM updated: ${pl(m[1], "change")}`],
  [/^«(.+)» es un tipo de archivo que no se puede subir\.$/, (m) => `«${m[1]}» is a file type that can't be uploaded.`],
  [/^«(.+)» ocupa ([\d.]+) MB: el máximo es (\d+) MB por (vídeo|archivo)\.$/, (m) => `«${m[1]}» is ${m[2]} MB: the maximum is ${m[3]} MB per ${m[4] === "vídeo" ? "video" : "file"}.`],
  [/^(.+): confirma los datos extraídos$/, (m) => `${DOC_EN[m[1]] ?? m[1]}: confirm the extracted data`],
];

/** Errores de las rutas de la API que se muestran en la interfaz. */
export const API_EXACT: Record<string, string> = {
  "Agencia no encontrada.": "Agency not found.", "Archivo no encontrado.": "File not found.", "Archivo no válido.": "Invalid file.",
  "Clave de API no válida.": "Invalid API key.", "Clave de API no válida. Usa Authorization: Bearer ul_…": "Invalid API key. Use Authorization: Bearer ul_…",
  "Confirma que la referencia catastral corresponde a la vivienda.": "Confirm that the cadastral reference matches the home.", "Contrato no encontrado.": "Contract not found.",
  "Crea tu cuenta gratis para ver el informe completo.": "Create your free account to see the full report.", "Datos no válidos.": "Invalid data.",
  "Elige la vivienda y confirma su referencia catastral.": "Choose the home and confirm its cadastral reference.", "Entra en tu cuenta para preguntar sobre el informe.": "Log in to ask about the report.",
  "Escribe la dirección con calle y número (y planta y puerta si las sabes), o la referencia catastral.": "Type the address with street and number (and floor and door if you know them), or the cadastral reference.",
  "Escribe un mensaje (máximo 12.000 caracteres).": "Write a message (max. 12,000 characters).", "Escribe una dirección con calle y número, o una referencia catastral.": "Type an address with street and number, or a cadastral reference.",
  "Escribe una pregunta.": "Write a question.", "Espera a que el informe del inmueble esté listo.": "Wait until the property report is ready.",
  "Este enlace ha caducado o ya no está activo.": "This link has expired or is no longer active.", "Este enlace ha caducado o ya no está activo. Pide uno nuevo a la inmobiliaria.": "This link has expired or is no longer active. Ask the agency for a new one.",
  "Este informe lo creó otra persona. Crea el tuyo desde la portada.": "Someone else created this report. Create your own from the home page.",
  "Formato de imagen que el lector no puede abrir en este navegador. El original queda guardado; súbelo en JPG o PDF para leerlo.": "Image format the reader can't open in this browser. The original is saved; upload it as JPG or PDF to read it.",
  "Inicia sesión para usar el lector de actas.": "Log in to use the minutes reader.", "Inicia sesión para usar el lector de documentos.": "Log in to use the document reader.",
  "Invitación no encontrada.": "Invitation not found.", "La subida no se completó.": "The upload didn't complete.", "No autorizado": "Unauthorised",
  "No he podido abrir la conversación.": "I couldn't open the conversation.", "No he podido responder ahora mismo. Vuelve a intentarlo.": "I couldn't answer right now. Please try again.",
  "No hemos podido leer las actas. Vuelve a intentarlo.": "We couldn't read the minutes. Please try again.", "No se ha podido desbloquear. Vuelve a intentarlo.": "Couldn't unlock it. Please try again.",
  "Pega el mensaje del interesado.": "Paste the interested party's message.", "Primero genera el anuncio.": "Generate the listing first.",
  "Revisa el título y la descripción de cada idioma.": "Check the title and description for each language.",
  "Se ha alcanzado el máximo de archivos de este enlace. Pide uno nuevo a la inmobiliaria.": "This link has reached its file limit. Ask the agency for a new one.",
  "Sin agencia.": "No agency.", "Has hecho muchas peticiones seguidas. Espera unos minutos y vuelve a intentarlo.": "You've made a lot of requests in a row. Wait a few minutes and try again.", "Solo quien creó el informe puede preguntar sobre él.": "Only the person who created the report can ask about it.",
  "Solo quien creó el informe puede usar el lector de documentos.": "Only the person who created the report can use the document reader.",
  "Solo los administradores o quien subió el archivo pueden borrarlo.": "Only admins or the person who uploaded the file can delete it.", "No se han podido borrar los archivos del inmueble. Vuelve a intentarlo.": "Couldn't delete the property's files. Please try again.",
  "Anuncio aprobado": "Approved listing", "Descripción del anuncio": "Listing description", Precio: "Price", "Tipo de inmueble": "Property type", Habitaciones: "Bedrooms", Baños: "Bathrooms", "Al menos una foto": "At least one photo",
  "Estado comercial: vendido": "Status: sold", "Estado comercial: alquilado": "Status: let", "Estado comercial: retirado": "Status: withdrawn",
  "El código postal tiene 5 cifras.": "The postcode has 5 digits.", "Enlace del feed creado.": "Feed link created.", "Enlace cambiado: actualízalo en los portales.": "Link changed: update it on the portals.",
  "Solo los administradores pueden crear o cambiar el enlace del feed.": "Only admins can create or change the feed link.", "Solo los administradores pueden conectar portales.": "Only admins can connect portals.",
  "Pega la clave de API o el usuario y la clave que te ha dado Fotocasa.": "Paste the API key or the user and password Fotocasa gave you.", "Portal no válido.": "Invalid portal.",
  "Marcado para publicar en portales.": "Marked to publish on portals.", "Quitado de los portales.": "Removed from portals.",
  "Claves guardadas.": "Keys saved.", "Claves borradas.": "Keys deleted.", "Este portal se conecta con la URL del feed, sin claves.": "This portal connects with the feed URL, without keys.",
  "Alguno de los datos es demasiado largo.": "One of the values is too long.", "Pega la clave de API, o el usuario y la contraseña, que te ha dado el portal.": "Paste the API key, or the user and password, the portal gave you.",
  "No se pudo guardar el orden.": "Couldn't save the order.", "No se pudo borrar el archivo.": "Couldn't delete the file.", "No se ha podido borrar el archivo. Vuelve a intentarlo.": "Couldn't delete the file. Please try again.",
  "Valida primero la referencia catastral de la vivienda.": "Validate the home's cadastral reference first.",
};
export const API_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Has llegado al máximo de (\d+) preguntas para este informe\.$/, (m) => `You've reached the limit of ${m[1]} questions for this report.`],
];

/** Textos que el sistema escribe en la actividad. */
export const ACTIVITY_EXACT: Record<string, string> = {
  "El agente de anuncios ha preparado un anuncio nuevo.": "The listings agent has prepared a new listing.",
  "Informe generado cruzando las fuentes oficiales.": "Report generated by cross-checking official sources.",
  "Oportunidad actualizada.": "Opportunity updated.",
  "El agente de contratos ha redactado el contrato de alquiler.": "The contracts agent has drafted the lease.",
  "El agente de contratos ha redactado el contrato de arras.": "The contracts agent has drafted the deposit contract.",
};
const STAGE_EN: Record<string, string> = { Nuevo: "New", Contactado: "Contacted", Visita: "Viewing", Oferta: "Offer", Ganado: "Won", Perdido: "Lost" };
const ROLE_EN: Record<string, string> = { propietario: "owner", comprador: "buyer", inquilino: "tenant", avalista: "guarantor", "administrador de fincas": "property manager", otro: "other" };
export const ACTIVITY_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^Anuncio aprobado por (.+)\.$/, (m) => `Listing approved by ${m[1] === "la agencia" ? "the agency" : m[1]}.`],
  [/^Alta o actualización desde (.+)\.$/, (m) => `Created or updated from ${m[1]}.`],
  [/^Contacto creado \((.+)\)\.$/, (m) => `Contact created (${m[1]}).`],
  [/^Nueva oportunidad \((.+)\)\.$/, (m) => `New opportunity (${m[1]}).`],
  [/^Contrato de (\w+) validado por (.+) \(plantilla (.+)\)\.$/, (m) => `${m[1] === "arras" ? "Deposit contract" : "Lease"} validated by ${m[2] === "la agencia" ? "the agency" : m[2]} (template ${m[3]}).`],
  [/^Contrato de (\w+): (.+)\.$/, (m) => `${m[1] === "arras" ? "Deposit contract" : "Lease"}: ${({ "vuelve a borrador": "back to draft", validado: "validated", firmado: "signed", anulado: "cancelled" } as Record<string, string>)[m[2]] ?? m[2]}.`],
  [/^Datos del documento confirmados por (.+)\.$/, (m) => `Document data confirmed by ${m[1] === "la agencia" ? "the agency" : m[1]}.`],
  [/^Justificante de la autorización recibido del propietario: (.+)\.$/, (m) => `Proof of authorisation received from the owner: ${m[1]}.`],
  [/^Leído: (.+?)( \(pendiente de revisar: tiene datos sensibles\))?\.$/, (m) => `Read: ${DOC_EN[m[1]] ?? m[1]}${m[2] ? " (awaiting review: contains sensitive data)" : ""}.`],
  [/^Archivo borrado: (.+)\.$/, (m) => `File deleted: ${m[1]}.`],
  [/^Estado comercial: (\w+); sale de los portales\.$/, (m) => `Status: ${({ vendido: "sold", alquilado: "let", retirado: "withdrawn", reservado: "reserved", disponible: "available" } as Record<string, string>)[m[1]] ?? m[1]}; taken off the portals.`],
  [/^Vinculado al inmueble como (.+)\.$/, (m) => `Linked to the property as ${ROLE_EN[m[1]] ?? m[1]}.`],
  [/^Estado: (\w+)( · .+)?\.$/, (m) => `Status: ${STAGE_EN[m[1]] ?? m[1]}${m[2] ?? ""}.`],
];

/** Motivos por los que el lector rechaza un documento (doc-verify). */
export const VERIFY_PATTERNS: [RegExp, (m: RegExpMatchArray) => string][] = [
  [/^La referencia catastral del documento \((.+)\) es de otra finca: la de este inmueble es (.+)\.$/, (m) => `The document's cadastral reference (${m[1]}) belongs to another building: this property's is ${m[2]}.`],
  [/^La referencia catastral del documento \((.+)\) es de otra vivienda del mismo edificio: la de este inmueble es (.+)\.$/, (m) => `The document's cadastral reference (${m[1]}) belongs to another home in the same building: this property's is ${m[2]}.`],
  [/^La dirección del documento \(«(.*)»\) no coincide con la del inmueble \(«(.*)»\)\.$/, (m) => `The document's address («${m[1]}») doesn't match the property's («${m[2]}»).`],
  [/^El número del documento \((.+)\) no es el del inmueble \((.+)\)\.$/, (m) => `The street number on the document (${m[1]}) isn't the property's (${m[2]}).`],
  [/^Es de otra planta \((.+)\); el inmueble está en la (.+)\.$/, (m) => `It is for another floor (${m[1]}); the property is on floor ${m[2]}.`],
  [/^Es de otra puerta \((.+)\); la del inmueble es la (.+)\.$/, (m) => `It is for another door (${m[1]}); the property's is ${m[2]}.`],
  [/^El documento es de (.+), no de (.+)\.$/, (m) => `The document is from ${m[1]}, not ${m[2]}.`],
  [/^El documento está incompleto(?:: falta (.+))?\.$/, (m) => `The document is incomplete${m[1] ? `: missing ${m[1]}` : ""}.`],
  [/^Documento rechazado y no guardado \((.+?)(?: · (.+))?\): (.+)$/s, (m) => `Document rejected and not saved (${DOC_EN[m[1]] ?? m[1]}${m[2] ? ` · ${m[2]}` : ""}): ${m[3]}`],
  [/^Documento rechazado \((.+?)\): (.+)$/, (m) => `Document rejected (${DOC_EN[m[1]] ?? m[1]}): ${m[2]}`],
  [/^Documento rechazado: (.+)$/, (m) => `Document rejected: ${m[1]}`],
  [/^(.+): documento rechazado, no es de este inmueble o está incompleto\. No se ha guardado\. Pregunta al asistente por qué y sube el correcto\.$/, (m) => `${DOC_EN[m[1]] ?? m[1]}: document rejected, it isn't this property's or it's incomplete. It hasn't been saved. Ask the assistant why and upload the right one.`],
];
export const VERIFY_EXACT: Record<string, string> = {
  "No trae la referencia catastral ni la dirección del inmueble: no se puede comprobar que sea de este inmueble.": "It has neither the cadastral reference nor the property's address: it can't be confirmed that it belongs to this property.",
};

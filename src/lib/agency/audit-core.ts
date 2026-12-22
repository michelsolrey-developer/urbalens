import type { Perm } from "./roles-core";

/**
 * Cada acción del panel con el permiso que pide y cómo se lee en el registro de actividad.
 * Una clave nueva aquí = una acción protegida y registrada. Sin datos personales en la etiqueta.
 */
export const ACTIONS = {
  // Lectura: no cambian nada de la agencia (o solo preferencias propias).
  "importar.previsualizar": { perm: "leer", label: "Previsualizar una importación" },
  "oportunidad.ver": { perm: "leer", label: "Ver una oportunidad" },
  "avisos.leidos": { perm: "leer", label: "Marcar avisos como leídos" },
  "avisos.preferencias": { perm: "leer", label: "Cambiar sus preferencias de aviso" },
  // Parar los agentes es un freno de emergencia: lo puede usar cualquiera del equipo (y queda registrado).
  "agente.pausar": { perm: "leer", label: "Parar todos los agentes" },

  // Prepara: crea y edita dentro de Urbalens.
  "inmueble.crear": { perm: "escribir", label: "Añadir un inmueble" },
  "inmueble.importar": { perm: "escribir", label: "Importar inmuebles" },
  "inmueble.reintentar": { perm: "escribir", label: "Volver a generar el informe de un inmueble" },
  "inmueble.alertas": { perm: "escribir", label: "Recalcular alertas" },
  "inmueble.ficha": { perm: "escribir", label: "Editar la ficha de un inmueble" },
  "inmueble.anuncio": { perm: "escribir", label: "Generar o editar un anuncio" },
  "inmueble.respuesta": { perm: "escribir", label: "Redactar una respuesta a un interesado" },
  "documento.subir": { perm: "escribir", label: "Subir un documento" },
  "documento.borrar": { perm: "escribir", label: "Quitar un documento" },
  "documento.enlace": { perm: "escribir", label: "Crear un enlace de subida de documentos" },
  "foto.editar": { perm: "escribir", label: "Ordenar o describir fotos" },
  "foto.borrar": { perm: "escribir", label: "Quitar una foto" },
  "contacto.crear": { perm: "escribir", label: "Crear un contacto" },
  "contacto.editar": { perm: "escribir", label: "Editar un contacto" },
  "contacto.vincular": { perm: "escribir", label: "Vincular un contacto a un inmueble" },
  "contacto.desvincular": { perm: "escribir", label: "Desvincular un contacto" },
  "contacto.importar": { perm: "escribir", label: "Importar contactos" },
  "contacto.exportar": { perm: "escribir", label: "Exportar los datos de un contacto" },
  "oportunidad.crear": { perm: "escribir", label: "Crear una oportunidad" },
  "oportunidad.editar": { perm: "escribir", label: "Editar una oportunidad" },
  "oportunidad.mover": { perm: "escribir", label: "Mover una oportunidad de etapa" },
  "oportunidad.nota": { perm: "escribir", label: "Añadir una nota a una oportunidad" },
  "actividad.crear": { perm: "escribir", label: "Añadir una actividad o tarea" },
  "actividad.hecha": { perm: "escribir", label: "Marcar una tarea como hecha" },
  "contrato.crear": { perm: "escribir", label: "Crear un contrato" },
  "contrato.editar": { perm: "escribir", label: "Editar un contrato" },
  "contrato.generar": { perm: "escribir", label: "Generar el texto de un contrato" },
  "representacion.pedir": { perm: "escribir", label: "Pedir un apoderamiento" },
  "tramite.preparar": { perm: "escribir", label: "Preparar un trámite" },
  "portal.datos": { perm: "escribir", label: "Editar los datos para portales" },
  "asistente.usar": { perm: "escribir", label: "Usar el asistente" },
  "agente.chat": { perm: "escribir", label: "Pedir algo al agente de IA" },
  "agente.confirmar": { perm: "escribir", label: "Confirmar o descartar una propuesta del agente" },
  "agente.probar": { perm: "escribir", label: "Probar un agente" },
  "agente.mejoras": { perm: "escribir", label: "Pedir mejoras para un agente" },
  "agente.cancelar_envio": { perm: "escribir", label: "Cancelar un envío programado" },
  "archivo.procesar": { perm: "escribir", label: "Leer un archivo con IA" },
  "oferta.registrar": { perm: "escribir", label: "Registrar una oferta" },
  "oferta.contraofertar": { perm: "escribir", label: "Registrar una contraoferta" },
  "candidatos.ia": { perm: "escribir", label: "Pedir a la IA que compare candidatos" },

  // Aprueba: lo que sale fuera de Urbalens o decide en nombre de la agencia.
  "anuncio.aprobar": { perm: "aprobar", label: "Aprobar un anuncio" },
  "anuncio.publicar": { perm: "aprobar", label: "Publicar o retirar un anuncio en portales" },
  "informe.compartir": { perm: "aprobar", label: "Compartir un informe con un cliente" },
  "informe.revocar": { perm: "aprobar", label: "Revocar un enlace compartido" },
  "documento.confirmar": { perm: "aprobar", label: "Confirmar un documento" },
  "contrato.validar": { perm: "aprobar", label: "Validar un contrato" },
  "contrato.estado": { perm: "aprobar", label: "Cambiar el estado de un contrato" },
  "representacion.estado": { perm: "aprobar", label: "Cambiar el estado de un apoderamiento" },
  "tramite.estado": { perm: "aprobar", label: "Cambiar el estado de un trámite" },
  "agente.decidir": { perm: "aprobar", label: "Enviar o descartar una respuesta del agente" },
  "agente.sugerencia": { perm: "aprobar", label: "Aceptar o rechazar una mejora del agente" },
  "agente.instrucciones": { perm: "aprobar", label: "Cambiar las instrucciones de un agente" },
  "agente.version": { perm: "aprobar", label: "Restaurar una versión de un agente" },
  "agente.autonomia": { perm: "aprobar", label: "Cambiar la autonomía de un agente" },
  "agente.activar": { perm: "aprobar", label: "Activar o desactivar un agente" },
  
  "agente.reanudar": { perm: "aprobar", label: "Reanudar los agentes" },
  "agente.envios": { perm: "aprobar", label: "Cambiar los ajustes de envío del agente" },
  "agente.visitas": { perm: "aprobar", label: "Cambiar los ajustes de visitas" },
  "oferta.decidir": { perm: "aprobar", label: "Aceptar, rechazar o retirar una oferta" },
  "candidato.elegir": { perm: "aprobar", label: "Elegir un candidato" },
  "candidato.deshacer": { perm: "aprobar", label: "Deshacer la elección de candidato" },
  "candidato.descartar": { perm: "aprobar", label: "Cerrar y avisar a los candidatos no elegidos" },
  "propietario.terna": { perm: "aprobar", label: "Enviar candidatos al propietario" },
  "captacion.alta": { perm: "escribir", label: "Dar de alta un propietario en captación" },
  "captacion.fase": { perm: "escribir", label: "Mover una oportunidad de captación" },
  "captacion.encargo": { perm: "aprobar", label: "Marcar el encargo como firmado" },
  "propuesta.crear": { perm: "escribir", label: "Preparar la propuesta al propietario" },
  "propuesta.revocar": { perm: "escribir", label: "Anular un enlace de propuesta" },
  "alquiler.cobro": { perm: "escribir", label: "Registrar un cobro de renta" },
  "alquiler.actualizar": { perm: "aprobar", label: "Actualizar la renta" },
  "incidencia.crear": { perm: "escribir", label: "Abrir una incidencia" },
  "incidencia.editar": { perm: "escribir", label: "Actualizar una incidencia" },
  "propietario.portal": { perm: "escribir", label: "Crear el portal del propietario" },
  "informe.preparar": { perm: "escribir", label: "Preparar el informe al propietario" },
  "informe.aprobar": { perm: "aprobar", label: "Aprobar el informe al propietario" },
  "informe.enviar": { perm: "aprobar", label: "Enviar el informe al propietario" },
  "impago.aprobar": { perm: "aprobar", label: "Aprobar un paso del impago (aviso al propietario o al avalista)" },
  "impago.promesa": { perm: "escribir", label: "Registrar una promesa de pago" },
  "impago.pausar": { perm: "escribir", label: "Pausar o reanudar los recordatorios de un impago" },
  "impago.plan": { perm: "escribir", label: "Proponer un plan de pagos al inquilino" },
  "impago.anular_plan": { perm: "escribir", label: "Anular un plan de pagos" },
  "impago.requerimiento": { perm: "escribir", label: "Preparar el borrador del requerimiento de pago" },
  "impago.ajustes": { perm: "administrar", label: "Ajustar los días de la escalera de impagos y si los recordatorios salen solos" },
  "edificio.crear": { perm: "escribir", label: "Crear un edificio o añadirle unidades del Catastro" },
  "edificio.editar": { perm: "escribir", label: "Editar los datos de un edificio o unir un inmueble a él" },
  "edificio.habitaciones": { perm: "escribir", label: "Dividir un piso en habitaciones" },
  "cliente.crear": { perm: "escribir", label: "Dar de alta un cliente propietario" },
  "cliente.editar": { perm: "escribir", label: "Editar los datos o los honorarios de un cliente" },
  "cliente.asignar": { perm: "escribir", label: "Cambiar el cliente de un inmueble o de un edificio" },
  "cliente.portal": { perm: "escribir", label: "Crear o enviar el portal de un cliente" },
  "cliente.informe": { perm: "escribir", label: "Preparar o editar el informe mensual de un cliente" },
  "cliente.enviar_informe": { perm: "aprobar", label: "Aprobar y enviar el informe mensual a un cliente" },
  "proveedor.crear": { perm: "escribir", label: "Dar de alta un proveedor" },
  "proveedor.editar": { perm: "escribir", label: "Editar un proveedor" },
  "conversacion.mensaje": { perm: "escribir", label: "Enviar un mensaje en una conversación" },
  "conversacion.nota": { perm: "escribir", label: "Dejar una nota interna en una conversación" },
  "conversacion.participante": { perm: "escribir", label: "Añadir a alguien a una conversación o renovar su enlace" },
  "conversacion.quitar": { perm: "escribir", label: "Quitar el acceso de alguien a una conversación" },
  "conversacion.estado": { perm: "escribir", label: "Cerrar o reabrir una conversación" },
  "mensaje.aprobar": { perm: "aprobar", label: "Aprobar un mensaje antes de enviarlo" },
  "mensaje.deshacer": { perm: "escribir", label: "Deshacer un mensaje del Gestor IA antes de que salga" },
  "orden.paso_ia": { perm: "escribir", label: "Confirmar, descartar o deshacer un paso del Gestor IA en una orden" },
  "conversacion.control": { perm: "escribir", label: "Tomar el control de un caso o devolvérselo al Gestor IA" },
  "conversacion.gestor": { perm: "escribir", label: "Pedir al Gestor IA que prepare una respuesta" },
  "orden.crear": { perm: "escribir", label: "Encargar un trabajo a un proveedor" },
  "orden.avanzar": { perm: "escribir", label: "Mover una orden de trabajo" },
  "orden.aprobar": { perm: "aprobar", label: "Aprobar el presupuesto de un proveedor" },
  "orden.propietario": { perm: "escribir", label: "Pedir al propietario que apruebe un presupuesto" },
  "orden.cancelar": { perm: "escribir", label: "Cancelar una orden de trabajo" },

  // Administra.
  "agencia.marca": { perm: "administrar", label: "Cambiar la marca de la agencia" },
  "agencia.legal": { perm: "administrar", label: "Cambiar los datos legales" },
  "inmueble.borrar": { perm: "administrar", label: "Borrar un inmueble" },
  "contacto.suprimir": { perm: "administrar", label: "Suprimir un contacto" },
  "equipo.invitar": { perm: "administrar", label: "Invitar a alguien al equipo" },
  "equipo.quitar": { perm: "administrar", label: "Quitar a alguien del equipo" },
  "equipo.rol": { perm: "administrar", label: "Cambiar el rol de alguien" },
  "clave.crear": { perm: "administrar", label: "Crear una clave de API" },
  "clave.revocar": { perm: "administrar", label: "Revocar una clave de API" },
  "conexion.quitar": { perm: "administrar", label: "Desconectar una cuenta" },
  "conexion.google": { perm: "administrar", label: "Conectar una cuenta de Google" },
  "crm.sincronizar": { perm: "administrar", label: "Conectar el feed del CRM" },
  "portal.feed": { perm: "administrar", label: "Crear o cambiar el feed de portales" },
  "portal.conexion": { perm: "administrar", label: "Conectar un portal" },
  "registro.ver": { perm: "administrar", label: "Ver el registro de actividad" },
  "reglas.editar": { perm: "administrar", label: "Cambiar las reglas de la IA" },
} as const satisfies Record<string, { perm: Perm; label: string }>;

export type ActionKey = keyof typeof ACTIONS;
export const isActionKey = (k: unknown): k is ActionKey => typeof k === "string" && k in ACTIONS;

/** Acciones que no pasan por una persona: la IA o el sistema. */
export const SYSTEM_LABEL: Record<string, string> = {
  "ia.accion": "La IA ha hecho una acción confirmada",
  "ia.envio": "Correo del agente de IA enviado",
  "ia.envio_programado": "Envío programado por la IA",
  "ia.gestor": "El Gestor IA ha actuado en un caso",
  "inquilino.plan": "El inquilino ha aceptado un plan de pagos",
  "sistema.envio": "Correo enviado desde Urbalens",
  "propietario.decision": "El propietario ha respondido a la terna",
  "propuesta.respuesta": "El propietario ha respondido a la propuesta",
  "propietario.presupuesto": "El propietario ha respondido a un presupuesto",
  "proveedor.orden": "El proveedor ha avanzado una orden de trabajo",
  "cliente.orden": "El cliente ha respondido a una orden de trabajo",
};

/** Qué hizo la IA al confirmar una propuesta (tipo de acción del agente → texto). */
export const AI_ACTION: Record<string, string> = {
  proponer_contacto: "Crear un contacto", proponer_oportunidad: "Crear una oportunidad", registrar_solicitud: "Registrar una solicitud",
  mover_oportunidad: "Mover una oportunidad", proponer_nota: "Añadir una nota", archivar_archivos: "Archivar documentos",
  proponer_proveedor: "Guardar un proveedor", activar_proveedor: "Pausar o reactivar un proveedor",
  escribir_en_caso: "Escribir en un caso", revisar_mensaje: "Revisar un mensaje del Gestor IA", anadir_persona_caso: "Añadir a alguien a un caso",
  acceso_persona_caso: "Cambiar el acceso de alguien a un caso", estado_caso: "Cerrar o reabrir un caso", encargar_trabajo: "Encargar un trabajo a un proveedor", mover_orden: "Avanzar una orden de trabajo", cambiar_regla: "Cambiar una regla de la IA", preparar_respuesta_caso: "Preparar una respuesta del Gestor IA", deshacer_mensaje: "Deshacer un mensaje del Gestor IA", revisar_paso_orden: "Revisar un paso del Gestor IA en una orden", control_caso: "Tomar o devolver el control de un caso",
  gestionar_impago: "Dar un paso en un impago",
  ajustar_impagos: "Ajustar la escalera de impagos",
  gestionar_edificio: "Gestionar un edificio",
  gestionar_cliente: "Gestionar un cliente propietario",
};
export const AGENT_NAME: Record<string, string> = { interesados: "Agente de interesados", documentacion: "Agente de documentación", anuncios: "Agente de anuncios", seguimiento: "Agente de seguimiento" };

/** Etiqueta legible de cualquier acción del registro (también las denegadas, «denegado:clave»). */
export function actionLabel(action: string): string {
  const denied = action.startsWith("denegado:");
  const key = denied ? action.slice(9) : action;
  const base = isActionKey(key) ? ACTIONS[key].label : SYSTEM_LABEL[key] ?? key;
  return denied ? `Sin permiso: ${base.charAt(0).toLowerCase()}${base.slice(1)}` : base;
}

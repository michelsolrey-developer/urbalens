/*
 * Regla del proyecto: todo lo que una persona puede hacer en el panel, el agente de IA de la agencia también lo
 * puede hacer (como consulta o como propuesta que la persona confirma). Este mapa lo hace explícito para la
 * comunicación triangular: cada acción del panel apunta a sus herramientas del agente, o al paso en que llegan.
 * Si se añade una acción nueva con estos prefijos a ACTIONS, el test falla hasta que se decida aquí.
 */
import type { ActionKey } from "./audit-core";
import type { ToolName } from "./agent-core";

export const COVERED_PREFIXES = ["proveedor.", "conversacion.", "mensaje.", "orden.", "reglas.", "impago.", "edificio.", "cliente."] as const;

export const AGENT_COVERAGE: Partial<Record<ActionKey, ToolName[] | { pendiente: string }>> = {
  "proveedor.crear": ["proponer_proveedor"],
  "proveedor.editar": ["proponer_proveedor", "activar_proveedor"],
  "conversacion.mensaje": ["escribir_en_caso"],
  "conversacion.nota": ["escribir_en_caso"],
  "conversacion.participante": ["anadir_persona_caso", "acceso_persona_caso"],
  "conversacion.quitar": ["acceso_persona_caso"],
  "conversacion.estado": ["estado_caso"],
  "mensaje.aprobar": ["revisar_mensaje"],
  "mensaje.deshacer": ["deshacer_mensaje"],
  "orden.paso_ia": ["revisar_paso_orden"],
  "conversacion.control": ["control_caso"],
  "conversacion.gestor": ["preparar_respuesta_caso"],
  "orden.crear": ["encargar_trabajo"],
  "orden.avanzar": ["mover_orden"],
  "orden.aprobar": ["mover_orden"],
  "orden.propietario": ["mover_orden"],
  "orden.cancelar": ["mover_orden"],
  "reglas.editar": ["cambiar_regla"],
  "impago.aprobar": ["gestionar_impago"],
  "impago.promesa": ["gestionar_impago"],
  "impago.pausar": ["gestionar_impago"],
  "impago.plan": ["gestionar_impago"],
  "impago.anular_plan": ["gestionar_impago"],
  "impago.requerimiento": ["gestionar_impago"],
  "impago.ajustes": ["ajustar_impagos"],
  "edificio.crear": ["gestionar_edificio"],
  "edificio.editar": ["gestionar_edificio"],
  "edificio.habitaciones": ["gestionar_edificio"],
  "cliente.crear": ["gestionar_cliente"],
  "cliente.editar": ["gestionar_cliente"],
  "cliente.asignar": ["gestionar_cliente"],
  "cliente.portal": ["gestionar_cliente"],
  "cliente.informe": ["gestionar_cliente"],
  "cliente.enviar_informe": ["gestionar_cliente"],
};

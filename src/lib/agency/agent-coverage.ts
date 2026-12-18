/*
 * Regla del proyecto: todo lo que una persona puede hacer en el panel, el agente de IA de la agencia también lo
 * puede hacer (como consulta o como propuesta que la persona confirma). Este mapa lo hace explícito para la
 * comunicación triangular: cada acción del panel apunta a sus herramientas del agente, o al paso en que llegan.
 * Si se añade una acción nueva con estos prefijos a ACTIONS, el test falla hasta que se decida aquí.
 */
import type { ActionKey } from "./audit-core";
import type { ToolName } from "./agent-core";

export const COVERED_PREFIXES = ["proveedor.", "conversacion.", "mensaje.", "orden."] as const;

export const AGENT_COVERAGE: Partial<Record<ActionKey, ToolName[] | { pendiente: string }>> = {
  "proveedor.crear": ["proponer_proveedor"],
  "proveedor.editar": ["proponer_proveedor", "activar_proveedor"],
  "conversacion.mensaje": { pendiente: "paso 5 · vista del caso" },
  "conversacion.nota": { pendiente: "paso 5 · vista del caso" },
  "conversacion.participante": { pendiente: "paso 5 · vista del caso" },
  "conversacion.quitar": { pendiente: "paso 5 · vista del caso" },
  "conversacion.estado": { pendiente: "paso 5 · vista del caso" },
  "mensaje.aprobar": { pendiente: "paso 5 · vista del caso" },
  "orden.crear": { pendiente: "paso 5 · encargar a proveedor" },
  "orden.avanzar": { pendiente: "paso 5 · encargar a proveedor" },
  "orden.aprobar": { pendiente: "paso 5 · encargar a proveedor" },
  "orden.propietario": { pendiente: "paso 5 · encargar a proveedor" },
  "orden.cancelar": { pendiente: "paso 5 · encargar a proveedor" },
};

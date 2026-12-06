import "server-only";
/**
 * Registra todos los tipos de trabajo de la cola. Cualquier sitio que ejecute la cola (runDue) importa este
 * módulo, para no reservar nunca un trabajo cuyo manejador no esté cargado.
 */
import "@/lib/agency/connections";
import "@/lib/agency/agents";
import "@/lib/agency/visits";
export { runDue, enqueue } from "./queue";

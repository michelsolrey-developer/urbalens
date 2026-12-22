import "server-only";
import { after } from "next/server";
// Registra todos los tipos de trabajo: cualquier ruta que procese la cola sabe ejecutarlos todos.
import "@/lib/agency/connections";
import "@/lib/agency/agents";
import "@/lib/agency/agents-ops";
import "@/lib/agency/visits";
import "@/lib/agency/rentals";
import "@/lib/agency/arrears";
import "@/lib/agency/clients";
import "@/lib/messaging/gestor";
import "@/lib/channels/inbound";
import { runDue } from "./queue";
export { runDue, enqueue } from "./queue";

let lastKick = 0;
/**
 * Procesa lo que ya toca (envíos programados, recordatorios) aprovechando el uso del panel, como mucho una vez
 * por minuto y por instancia. Complementa al cron diario y a los avisos de Gmail. Si no hay nada, es una consulta.
 */
export function kickQueue() {
  const now = Date.now();
  if (now - lastKick < 60_000) return;
  lastKick = now;
  after(() => runDue({ budgetMs: 20_000, limit: 5 }).catch((e) => console.error("trabajos", e)));
}

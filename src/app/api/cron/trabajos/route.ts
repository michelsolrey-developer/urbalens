import { NextResponse } from "next/server";
import { env } from "@/lib/env";
import { dailyConnections, purgeLeadDocuments } from "@/lib/agency/connections";
import { runDue } from "@/lib/jobs/all";
import { purgeChannelEvents } from "@/lib/channels/inbound";
import { safeEqual } from "@/lib/security/safe-equal";
import { settle } from "@/lib/messaging/service";
import { weeklyImprovements } from "@/lib/agency/agents";
import { dailyAgents } from "@/lib/agency/agents-ops";
import { monthlyOwnerReports } from "@/lib/agency/rentals";
import { dailyArrears } from "@/lib/agency/arrears";
import { dailyIte } from "@/lib/agency/buildings";
import { monthlyClientReports } from "@/lib/agency/clients";

export const maxDuration = 300;

/** Tarea programada (vercel.json): renueva los avisos de Gmail, borra los documentos caducados, pone a trabajar a los agentes, prepara los informes mensuales al propietario (días 1 a 3), programa los recordatorios de impago, y ejecuta la cola. */
export async function GET(req: Request) {
  if (!safeEqual(req.headers.get("authorization"), `Bearer ${env.cronSecret()}`)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  await dailyConnections().catch((e) => console.error("conexiones", e));
  const purged = await purgeLeadDocuments().catch((e) => { console.error("documentos", e); return 0; });
  await purgeChannelEvents().catch((e) => console.error("eventos de canal", e));
  const suggested = await weeklyImprovements().catch((e) => { console.error("mejoras", e); return 0; });
  const agencies = await dailyAgents().catch((e) => { console.error("agentes", e); return 0; });
  const reports = await monthlyOwnerReports().catch((e) => { console.error("informes propietario", e); return 0; });
  const clientReports = await monthlyClientReports().catch((e) => { console.error("informes de cliente", e); return 0; });
  const arrears = await dailyArrears().catch((e) => { console.error("impagos", e); return 0; });
  const ite = await dailyIte().catch((e) => { console.error("ite", e); return 0; });
  // Respaldo del reloj de cada minuto: si pg_cron fallara, lo programado sale al menos una vez al día.
  await settle().catch((e) => console.error("programados", e));
  const r = await runDue({ budgetMs: 270_000, limit: 20 });
  return NextResponse.json({ ok: true, purged, suggested, agencies, reports, clientReports, arrears, ite, ...r });
}

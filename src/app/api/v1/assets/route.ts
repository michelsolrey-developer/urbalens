import { NextResponse, after } from "next/server";
import { z } from "zod";
import { addAssets, agencyFromApiKey, processPending } from "@/lib/agency/service";
import { ApiAsset, findAsset, listAssets, origin, toPublic } from "@/lib/agency/api";

export const maxDuration = 300;

const unauthorized = () => NextResponse.json({ error: "Clave de API no válida. Usa Authorization: Bearer ul_…" }, { status: 401 });

/** Lista la cartera de la agencia con estado, alertas y enlaces. */
export async function GET(req: Request) {
  const agencyId = await agencyFromApiKey(req);
  if (!agencyId) return unauthorized();
  const base = origin(req);
  return NextResponse.json({ assets: (await listAssets(agencyId)).map((a) => toPublic(a, base)) });
}

const Body = z.union([ApiAsset, z.object({ assets: z.array(ApiAsset).min(1).max(100) })]);

/**
 * Alta o actualización (por external_ref) de uno o varios inmuebles. Los informes se generan
 * en segundo plano: consulta GET /api/v1/assets/{external_ref} para ver el estado.
 */
export async function POST(req: Request) {
  const agencyId = await agencyFromApiKey(req);
  if (!agencyId) return unauthorized();
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Datos no válidos.", issues: parsed.error.issues.slice(0, 5) }, { status: 400 });
  const rows = "assets" in parsed.data ? parsed.data.assets : [parsed.data];
  try { await addAssets(agencyId, rows, { source: "api", agentId: null }); }
  catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "No se pudo dar de alta." }, { status: 402 }); }
  after(() => processPending(agencyId, 4).then(() => undefined));
  const base = origin(req);
  const out = await Promise.all(rows.map((r) => findAsset(agencyId, r.external_ref)));
  return NextResponse.json({ assets: out.filter(Boolean).map((a) => toPublic(a!, base)) }, { status: 202 });
}

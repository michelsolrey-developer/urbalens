import { NextResponse } from "next/server";
import { member } from "@/lib/agency/api-auth";
import { searchAll } from "@/lib/agency/search";

/** Sugerencias de la barra superior: inmuebles, contactos y oportunidades que coinciden. */
export async function GET(req: Request) {
  const r = await member();
  if ("error" in r) return r.error;
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 120);
  if (q.length < 2) return NextResponse.json({ assets: { total: 0, items: [] }, contacts: { total: 0, items: [] }, leads: { total: 0, items: [] } });
  return NextResponse.json(await searchAll(r.m, q, 5), { headers: { "Cache-Control": "no-store" } });
}

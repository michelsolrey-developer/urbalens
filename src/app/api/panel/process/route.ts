import { NextResponse } from "next/server";
import { currentUser, getMembership, processPending } from "@/lib/agency/service";

export const maxDuration = 300;

/** Genera los siguientes informes pendientes de la agencia del usuario. El panel lo llama en bucle. */
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  const m = await getMembership(user.id);
  if (!m) return NextResponse.json({ error: "Sin agencia." }, { status: 403 });
  const r = await processPending(m.agency.id, 2);
  return NextResponse.json(r);
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { member } from "@/lib/agency/api-auth";
import { limited } from "@/lib/rate-limit";
import { listNotifications, markRead, unreadCount } from "@/lib/agency/notify";

/** Últimos avisos de la persona (para la campana) y cuántos quedan sin leer. */
export async function GET() {
  const r = await member();
  if ("error" in r) return r.error;
  const [items, unread] = await Promise.all([listNotifications(r.m.userId, { limit: 15 }), unreadCount(r.m.userId)]);
  return NextResponse.json({ items, unread }, { headers: { "Cache-Control": "no-store" } });
}

const Body = z.union([z.object({ all: z.literal(true) }), z.object({ ids: z.array(z.string().uuid()).min(1).max(200) })]);

/** Marca avisos como leídos (unos concretos o todos). */
export async function POST(req: Request) {
  const r = await member();
  if ("error" in r) return r.error;
  const stop = await limited("notifications", r.m.userId);
  if (stop) return stop;
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Petición no válida." }, { status: 400 });
  await markRead(r.m.userId, "all" in parsed.data ? "todos" : parsed.data.ids);
  return NextResponse.json({ unread: await unreadCount(r.m.userId) });
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { member } from "@/lib/agency/api-auth";
import { limited } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { pushToUser } from "@/lib/push";

const Sub = z.object({ endpoint: z.string().url().max(1000).startsWith("https://"), keys: z.object({ p256dh: z.string().min(20).max(200), auth: z.string().min(8).max(100) }) });

/** Activa los avisos en este dispositivo (guarda la suscripción del navegador). */
export async function POST(req: Request) {
  const r = await member();
  if ("error" in r) return r.error;
  const stop = await limited("notifications", r.m.userId);
  if (stop) return stop;
  const body = await req.json().catch(() => null);
  if (body?.test === true) {
    const n = await pushToUser(r.m.userId, { title: "Urbalens", body: "Así te llegarán los avisos de tu cartera.", url: "/panel/avisos", tag: "prueba" });
    return NextResponse.json({ sent: n });
  }
  const parsed = Sub.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: "Suscripción no válida." }, { status: 400 });
  const s = parsed.data;
  const { error } = await createAdminClient().from("push_subscriptions").upsert(
    { user_id: r.m.userId, endpoint: s.endpoint, p256dh: s.keys.p256dh, auth: s.keys.auth, user_agent: req.headers.get("user-agent")?.slice(0, 300) ?? null, failures: 0 },
    { onConflict: "endpoint" },
  );
  if (error) return NextResponse.json({ error: "No se pudo activar." }, { status: 500 });
  return NextResponse.json({ ok: true });
}

/** Desactiva los avisos en este dispositivo. */
export async function DELETE(req: Request) {
  const r = await member();
  if ("error" in r) return r.error;
  const endpoint = String((await req.json().catch(() => ({})))?.endpoint ?? "");
  if (endpoint) await createAdminClient().from("push_subscriptions").delete().eq("user_id", r.m.userId).eq("endpoint", endpoint);
  return NextResponse.json({ ok: true });
}

import "server-only";
import { createECDH, createHash, hkdfSync } from "node:crypto";
import webpush from "web-push";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Notificaciones push (Web Push). Las claves VAPID se derivan (HKDF) del secreto del servidor que ya
 * vive en Vercel, como el cifrado de las claves de los portales: no hay ningún secreto nuevo que guardar.
 * Si ese secreto cambia, las claves cambian y cada dispositivo tiene que volver a activar los avisos.
 */
let keys: { publicKey: string; privateKey: string } | null = null;
export function vapidKeys() {
  if (keys) return keys;
  let seed = Buffer.from(hkdfSync("sha256", env.supabaseSecretKey(), "urbalens", "web-push:vapid", 32));
  for (;;) {
    try {
      const ecdh = createECDH("prime256v1");
      ecdh.setPrivateKey(seed);
      keys = { publicKey: ecdh.getPublicKey().toString("base64url"), privateKey: seed.toString("base64url") };
      return keys;
    } catch {
      // Prácticamente imposible (clave fuera de la curva): se deriva otra de forma determinista.
      seed = createHash("sha256").update(seed).digest();
    }
  }
}

export type PushPayload = { title: string; body: string; url: string; tag?: string };

/** Envía una notificación a todos los dispositivos de una persona. Devuelve cuántos la recibieron. */
export async function pushToUser(userId: string, payload: PushPayload): Promise<number> {
  const db = createAdminClient();
  const { data: subs } = await db.from("push_subscriptions").select("id, endpoint, p256dh, auth, failures").eq("user_id", userId);
  if (!subs?.length) return 0;
  const k = vapidKeys();
  let ok = 0;
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), {
        vapidDetails: { subject: "mailto:contacto@urbalens.com", publicKey: k.publicKey, privateKey: k.privateKey },
        TTL: 60 * 60 * 24, urgency: "normal", topic: payload.tag?.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined,
      });
      ok++;
      await db.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), failures: 0 }).eq("id", s.id);
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // 404/410: el navegador ya no tiene esa suscripción. Tras varios fallos seguidos, también se borra.
      if (status === 404 || status === 410 || s.failures >= 5) await db.from("push_subscriptions").delete().eq("id", s.id);
      else await db.from("push_subscriptions").update({ failures: s.failures + 1 }).eq("id", s.id);
      if (status !== 404 && status !== 410) console.error("push", status, (e as Error).message);
    }
  }));
  return ok;
}

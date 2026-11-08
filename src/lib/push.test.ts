import { describe, expect, it } from "vitest";
import webpush from "web-push";

describe("push · claves VAPID derivadas", () => {
  it("son válidas, estables y no dependen de ningún secreto nuevo", async () => {
    process.env.SUPABASE_SECRET_KEY = "sb_secret_de_prueba_1234567890";
    const { vapidKeys } = await import("./push");
    const k = vapidKeys();
    expect(Buffer.from(k.publicKey, "base64url")).toHaveLength(65);
    expect(Buffer.from(k.privateKey, "base64url")).toHaveLength(32);
    expect(vapidKeys()).toEqual(k);
    // web-push las acepta (lanzaría si no fueran válidas).
    expect(() => webpush.getVapidHeaders("https://fcm.googleapis.com", "mailto:contacto@urbalens.com", k.publicKey, k.privateKey, "aes128gcm")).not.toThrow();
  });
});

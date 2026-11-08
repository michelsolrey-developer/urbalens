import "server-only";

/**
 * Envío de correo con Resend (API HTTP, sin dependencias). Queda inactivo hasta que existan
 * RESEND_API_KEY y EMAIL_FROM en Vercel; para enviar a terceros, Resend exige verificar el dominio.
 */
export const emailEnabled = () => !!process.env.RESEND_API_KEY && !!process.env.EMAIL_FROM;

export async function sendEmail(to: string, subject: string, html: string, text: string): Promise<"enviado" | "desactivado" | "error"> {
  if (!emailEnabled()) return "desactivado";
  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_FROM, to, subject, html, text }),
    });
    if (!r.ok) { console.error("email", r.status, await r.text().catch(() => "")); return "error"; }
    return "enviado";
  } catch (e) {
    console.error("email", e);
    return "error";
  }
}

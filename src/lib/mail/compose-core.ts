/** Composición de correos para enviarlos por la API de Gmail (RFC 2822 en base64url). Puro: se prueba en compose.test.ts. */

const enc = (s: string) => (/^[\x20-\x7e]*$/.test(s) ? s : `=?UTF-8?B?${Buffer.from(s, "utf8").toString("base64")}?=`);
const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim();

export function replySubject(subject: string) {
  const s = clean(subject) || "Tu consulta";
  return /^re:/i.test(s) ? s : `Re: ${s}`;
}

export function buildRaw(m: { to: string; subject: string; body: string; fromName?: string | null; inReplyTo?: string | null }) {
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(m.to)) throw new Error("El interesado no tiene un email válido.");
  const headers = [
    `To: ${m.to}`,
    ...(m.fromName ? [`From: ${enc(clean(m.fromName))} <me>`] : []),
    `Subject: ${enc(clean(m.subject))}`,
    "MIME-Version: 1.0",
    'Content-Type: text/plain; charset="UTF-8"',
    "Content-Transfer-Encoding: base64",
    ...(m.inReplyTo ? [`In-Reply-To: ${clean(m.inReplyTo)}`, `References: ${clean(m.inReplyTo)}`] : []),
  ];
  const body = Buffer.from(m.body.replace(/\r?\n/g, "\r\n"), "utf8").toString("base64").replace(/(.{76})/g, "$1\r\n");
  return Buffer.from(`${headers.join("\r\n")}\r\n\r\n${body}`, "utf8").toString("base64url");
}

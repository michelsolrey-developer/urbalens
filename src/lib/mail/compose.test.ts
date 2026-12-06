import { describe, expect, it } from "vitest";
import { buildRaw, replySubject } from "./compose-core";

const decode = (raw: string) => Buffer.from(raw, "base64url").toString("utf8");

describe("composición de correos", () => {
  it("asunto de respuesta sin duplicar «Re:»", () => {
    expect(replySubject("Piso en Gràcia")).toBe("Re: Piso en Gràcia");
    expect(replySubject("RE: Piso")).toBe("RE: Piso");
    expect(replySubject("")).toBe("Re: Tu consulta");
  });
  it("cabeceras en UTF-8, respuesta en el hilo y cuerpo en base64", () => {
    const txt = decode(buildRaw({ to: "laura@gmail.com", subject: "Re: Sant Magí 24", body: "Hola Laura,\nGracias.", fromName: "Finques Gràcia", inReplyTo: "<abc@mail.gmail.com>" }));
    expect(txt).toContain("To: laura@gmail.com");
    expect(txt).toContain("Subject: =?UTF-8?B?");
    expect(txt).toContain("In-Reply-To: <abc@mail.gmail.com>");
    const body = txt.split("\r\n\r\n")[1].replace(/\r\n/g, "");
    expect(Buffer.from(body, "base64").toString("utf8")).toBe("Hola Laura,\r\nGracias.");
  });
  it("no deja inyectar cabeceras ni enviar a un email inválido", () => {
    const txt = decode(buildRaw({ to: "a@b.es", subject: "Hola\r\nBcc: x@y.com", body: "x" }));
    expect(txt).not.toMatch(/\r\nBcc:/);
    expect(() => buildRaw({ to: "no-es-un-email", subject: "x", body: "x" })).toThrow();
  });
});

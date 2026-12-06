import { describe, expect, it } from "vitest";
import { classify, extractLead, htmlToText, parseAddress, parseGmail, portalOf, type GmailMessage } from "./parse-core";

const enc = (s: string) => Buffer.from(s).toString("base64url");
const gm = (o: { from: string; subject: string; text?: string; html?: string; replyTo?: string }): GmailMessage => ({
  id: "m1", threadId: "t1", internalDate: String(Date.UTC(2026, 11, 6, 10)),
  payload: {
    mimeType: "multipart/alternative",
    headers: [{ name: "From", value: o.from }, { name: "Subject", value: o.subject }, ...(o.replyTo ? [{ name: "Reply-To", value: o.replyTo }] : [])],
    parts: [...(o.text ? [{ mimeType: "text/plain", body: { data: enc(o.text) } }] : []), ...(o.html ? [{ mimeType: "text/html", body: { data: enc(o.html) } }] : []), { mimeType: "application/pdf", filename: "nomina.pdf", body: { attachmentId: "a1" } }],
  },
});

describe("lectura de correos", () => {
  it("cabeceras, texto y adjuntos", () => {
    const m = parseGmail(gm({ from: '"Laura Gómez" <Laura.G@gmail.com>', subject: "Piso Gràcia", text: "Hola" }));
    expect(m.from).toEqual({ name: "Laura Gómez", email: "laura.g@gmail.com" });
    expect(m.text).toBe("Hola");
    expect(m.attachments).toEqual([{ name: "nomina.pdf", mime: "application/pdf", id: "a1" }]);
    expect(parseAddress("solo@correo.es")).toEqual({ name: null, email: "solo@correo.es" });
  });
  it("si solo hay HTML, lo convierte en texto", () => {
    expect(htmlToText("<p>Nombre: Ana</p><p>Tel&eacute;fono:&nbsp;612 345 678</p><style>x{}</style>")).toContain("Nombre: Ana\n");
  });
  it("reconoce los portales por el dominio del remitente", () => {
    expect(portalOf("noreply@mail.idealista.com")).toBe("Idealista");
    expect(portalOf("contactos@fotocasa.es")).toBe("Fotocasa");
    expect(portalOf("laura@gmail.com")).toBeNull();
  });
});

describe("solicitud de un portal", () => {
  const idealista = parseGmail(gm({
    from: "idealista <noreply@idealista.com>", subject: "Nuevo mensaje sobre tu anuncio P-2041", replyTo: "Laura Gómez <laura.gomez@gmail.com>",
    text: "Tienes un nuevo contacto\nNombre: Laura Gómez\nTeléfono: +34 612 345 678\nMensaje: Somos dos y podríamos entrar en marzo\nReferencia: P-2041\nResponder en idealista.com",
  }));
  it("saca el contacto, el mensaje y la referencia del inmueble", () => {
    const l = extractLead(idealista, ["P-2041", "P-2042"]);
    expect(l).toMatchObject({ portal: "Idealista", name: "Laura Gómez", email: "laura.gomez@gmail.com", phone: "+34612345678", message: "Somos dos y podríamos entrar en marzo", ref: "P-2041", complete: true });
    expect(classify(idealista)).toBe("portal");
  });
  it("sin Reply-To, toma el email del texto y descarta los del portal", () => {
    const m = parseGmail(gm({ from: "Fotocasa <contacto@fotocasa.es>", subject: "Contacto", text: "Nombre: Marc\nEmail: marc.ribas@outlook.com\nEscríbenos a ayuda@fotocasa.es" }));
    expect(extractLead(m)).toMatchObject({ name: "Marc", email: "marc.ribas@outlook.com", phone: null });
  });
});

describe("interesado que escribe directamente", () => {
  it("se reconoce si pregunta por un piso; el resto es «otro»", () => {
    const direct = parseGmail(gm({ from: "Sophie Keller <sophie@example.de>", subject: "Flat in Carrer Fàbrica", text: "Hi, I'm interested in the flat, is it available for a viewing?" }));
    expect(classify(direct)).toBe("interesado");
    expect(extractLead(direct)).toMatchObject({ portal: null, name: "Sophie Keller", email: "sophie@example.de" });
    const factura = parseGmail(gm({ from: "Endesa <facturas@endesa.es>", subject: "Tu factura de noviembre", text: "Importe: 58,20 €" }));
    expect(classify(factura)).toBe("otro");
  });
});

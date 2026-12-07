import { describe, expect, it } from "vitest";
import { currentOffer, notChosenMessage, ownerAlias, ownerView, rankCandidates, whyFirst, type CandidateInput, type Offer } from "./selection-core";

const now = new Date("2026-12-10T12:00:00Z");
const base = (o: Partial<CandidateInput> & { leadId: string; name: string }): CandidateInput => ({
  contactId: null, email: null, phone: null, status: "visita", source: "idealista", createdAt: "2026-12-01T10:00:00Z", lastActivityAt: "2026-12-09T10:00:00Z",
  docs: [], visits: [], offers: [], ...o,
});
const offer = (o: Partial<Offer> & { amount: number }): Offer => ({
  id: Math.random().toString(36).slice(2), lead_id: "x", parent_id: null, party: "interesado", financing: null, move_in: null, deposit_months: null,
  conditions: null, valid_until: null, status: "abierta", created_at: "2026-12-08T10:00:00Z", decided_at: null, decided_via: null, ...o,
});
const rentCtx = { operation: "alquiler", price: 1200, incomeMultiple: 3, required: ["dni", "nomina"] as ("dni" | "nomina")[], now };

describe("selección en alquiler", () => {
  const solvent = base({ leadId: "a", name: "Laura Gómez Ruiz", docs: [{ kind: "dni", holder: "Laura", net_monthly: null }, { kind: "nomina", holder: "Laura", net_monthly: 2100, contract_type: "indefinido" }, { kind: "nomina", holder: "Pere", net_monthly: 1800 }], visits: [{ starts_at: "2026-12-05T17:00:00Z", status: "reservada" }] });
  const short = base({ leadId: "b", name: "Marc Puig", docs: [{ kind: "dni", holder: "Marc", net_monthly: null }, { kind: "nomina", holder: "Marc", net_monthly: 2000, contract_type: "temporal" }], visits: [{ starts_at: "2026-12-06T17:00:00Z", status: "reservada" }] });
  const noDocs = base({ leadId: "c", name: "Anna", createdAt: "2026-11-20T10:00:00Z" });
  const r = rankCandidates([short, noDocs, solvent], rentCtx);

  it("pone delante a quien acredita ingresos y documentación, y deja al final a quien no llega", () => {
    expect(r.map((x) => x.leadId)).toEqual(["a", "c", "b"]);
    expect(r[0].solvency).toBe("cumple");
    expect(r[0].ratio).toBe(3.3);
    expect(r[2].blockers).toContain("No llega al mínimo de ingresos");
  });
  it("cada señal lleva su fuente", () => {
    expect(r[0].signals.every((s) => s.source.length > 0)).toBe(true);
    expect(r[0].signals.find((s) => s.text.startsWith("Ingresos"))?.source).toBe("2 nóminas leídas por la IA");
  });
  it("explica por qué el primero va delante", () => {
    expect(whyFirst(r)).toMatch(/^Laura va delante por:/);
  });
  it("no incluye a los descartados", () => {
    expect(rankCandidates([{ ...solvent, status: "perdido" }], rentCtx)).toHaveLength(0);
  });
});

describe("selección en venta", () => {
  const ctx = { operation: "venta", price: 300000, incomeMultiple: null, required: [], now };
  const cash = base({ leadId: "a", name: "Joan", visits: [{ starts_at: "2026-12-02T10:00:00Z", status: "reservada" }], offers: [offer({ amount: 285000, financing: "contado" })] });
  const high = base({ leadId: "b", name: "Marta", visits: [{ starts_at: "2026-12-02T10:00:00Z", status: "reservada" }], offers: [offer({ amount: 300000, financing: "hipoteca_en_estudio" })] });
  const none = base({ leadId: "c", name: "Pau" });
  const r = rankCandidates([none, high, cash], ctx);
  it("una oferta al contado sin bloqueos va delante de una más alta con la hipoteca sin aprobar", () => {
    expect(r.map((x) => x.leadId)).toEqual(["a", "b", "c"]);
    expect(r[1].blockers).toContain("Financiación sin confirmar");
    expect(r[2].blockers).toEqual(expect.arrayContaining(["Sin oferta", "No ha visitado el inmueble"]));
  });
  it("una oferta caducada se marca", () => {
    const late = rankCandidates([base({ leadId: "d", name: "X", visits: cash.visits, offers: [offer({ amount: 310000, financing: "contado", valid_until: "2026-12-01" })] })], ctx);
    expect(late[0].blockers).toContain("Su oferta ha caducado");
  });
});

describe("ofertas y propietario", () => {
  it("la contraoferta abierta se muestra junto a la oferta a la que responde", () => {
    const a = offer({ id: "a", amount: 395000, status: "superada", created_at: "2026-12-04T10:00:00Z" });
    const c = offer({ id: "c", parent_id: "a", party: "propietario", amount: 412000, created_at: "2026-12-05T10:00:00Z" });
    expect(currentOffer([a, c])).toEqual({ offer: a, counter: c });
    const ok = { ...c, status: "aceptada" as const };
    expect(currentOffer([a, ok])).toEqual({ offer: ok, counter: null });
  });

  it("la contraoferta del propietario es la que llega después de la oferta", () => {
    const o1 = offer({ amount: 280000, created_at: "2026-12-01T10:00:00Z" });
    const c1 = offer({ amount: 295000, party: "propietario", created_at: "2026-12-02T10:00:00Z" });
    expect(currentOffer([o1, c1])).toEqual({ offer: o1, counter: c1 });
    expect(currentOffer([{ ...o1, status: "superada" }]).offer).toBeNull();
  });
  it("al propietario solo le llega el nombre de pila y la inicial, sin contacto ni documentos", () => {
    expect(ownerAlias("Laura Gómez Ruiz")).toBe("Laura G.");
    expect(ownerAlias("Anna")).toBe("Anna");
    const [r] = rankCandidates([base({ leadId: "a", name: "Laura Gómez", email: "laura@example.com", phone: "600000000" })], rentCtx);
    const v = ownerView(r, true);
    expect(JSON.stringify(v)).not.toMatch(/example\.com|600000000|Gómez/);
  });
  it("el mensaje a quien no se elige no da motivos personales", () => {
    const t = notChosenMessage({ name: "Laura Gómez", address: "Mallorca 220", agency: "Finques", rental: true });
    expect(t).toMatch(/^Hola, Laura:/);
    expect(t).not.toMatch(/ingresos|nómina|solvencia/i);
  });
});

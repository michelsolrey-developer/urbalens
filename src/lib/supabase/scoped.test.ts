import { describe, expect, it } from "vitest";
import { forAgency } from "./scoped";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";
// Cliente falso que apunta cada llamada, para ver qué filtros se aplican.
function spy() {
  const calls: unknown[][] = [];
  const chain: Record<string, (...a: unknown[]) => unknown> = {};
  for (const k of ["select", "update", "delete", "insert", "upsert", "eq"]) chain[k] = (...a) => { calls.push([k, ...a]); return chain; };
  const client = { from: (t: string) => { calls.push(["from", t]); return chain; } };
  return { calls, client: client as never };
}

describe("forAgency", () => {
  it("rechaza ids de agencia no válidos y tablas que no son de agencia", () => {
    expect(() => forAgency("x", spy().client)).toThrow("Agencia no válida");
    expect(() => forAgency(A, spy().client).from("reports" as never)).toThrow("no es de agencia");
  });
  it("filtra por agencia al leer, cambiar y borrar", () => {
    const s = spy();
    const a = forAgency(A, s.client);
    a.from("agency_threads").select("id");
    a.from("agency_threads").update({ status: "cerrada" });
    a.from("agency_threads").delete();
    expect(s.calls.filter((c) => c[0] === "eq")).toEqual([["eq", "agency_id", A], ["eq", "agency_id", A], ["eq", "agency_id", A]]);
  });
  it("pone la agencia en cada alta y no deja escribir datos de otra", () => {
    const s = spy();
    const a = forAgency(A, s.client);
    a.from("agency_messages").insert([{ body: "hola" }]);
    expect(s.calls.find((c) => c[0] === "insert")?.[1]).toEqual([{ body: "hola", agency_id: A }]);
    expect(() => a.from("agency_messages").insert({ body: "x", agency_id: B })).toThrow("otra agencia");
    expect(() => a.from("agency_threads").update({ agency_id: B })).toThrow("otra agencia");
  });
});

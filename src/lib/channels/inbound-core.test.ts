import { describe, expect, it } from "vitest";
import { parsePubsubPush, receiveEventWith, type InboundDeps, type InboundRow } from "./inbound-core";

/** Dobles en memoria: guardan como la tabla real (único por canal + id del proveedor). */
function fakeDeps() {
  const rows = new Map<string, number>();
  const jobs: { kind: string; payload: Record<string, unknown>; dedupeKey: string }[] = [];
  const deps: InboundDeps = {
    insertIfNew: async (r: InboundRow) => {
      const k = `${r.channel}|${r.provider_event_id}`;
      if (rows.has(k)) return null;
      rows.set(k, rows.size + 1);
      return rows.size;
    },
    enqueue: async (kind, payload, o) => { jobs.push({ kind, payload, dedupeKey: o.dedupeKey }); },
  };
  return { deps, rows, jobs };
}

describe("entrada de eventos externos", () => {
  it("el mismo evento recibido dos veces crea un solo trabajo", async () => {
    const { deps, jobs } = fakeDeps();
    const a = await receiveEventWith(deps, "email", "gmail:123", { source: "gmail_push" });
    const b = await receiveEventWith(deps, "email", "gmail:123", { source: "gmail_push" });
    expect(a.status).toBe("nuevo");
    expect(b.status).toBe("repetido");
    expect(jobs).toHaveLength(1);
    expect(jobs[0]).toMatchObject({ kind: "canal.evento", dedupeKey: "evento:1" });
  });

  it("el mismo id en otro canal es otro evento", async () => {
    const { deps, jobs } = fakeDeps();
    await receiveEventWith(deps, "email", "abc", {});
    await receiveEventWith(deps, "whatsapp", "abc", {});
    expect(jobs).toHaveLength(2);
  });

  it("rechaza ids raros sin tocar la base de datos", async () => {
    const { deps, rows } = fakeDeps();
    expect((await receiveEventWith(deps, "email", "", {})).status).toBe("invalido");
    expect((await receiveEventWith(deps, "email", "a b; drop", {})).status).toBe("invalido");
    expect((await receiveEventWith(deps, "email", "x".repeat(201), {})).status).toBe("invalido");
    expect(rows.size).toBe(0);
  });

  it("lee un aviso push de Pub/Sub", () => {
    const data = Buffer.from(JSON.stringify({ emailAddress: "a@b.es", historyId: 991 })).toString("base64");
    expect(parsePubsubPush({ message: { data, messageId: "777" } })).toEqual({ messageId: "777", emailAddress: "a@b.es", historyId: "991" });
    expect(parsePubsubPush({ message: { data, message_id: "778" } })?.messageId).toBe("778");
    expect(parsePubsubPush({ message: { data } })).toBeNull();
    expect(parsePubsubPush({ message: { data: "no-es-json", messageId: "1" } })).toBeNull();
    expect(parsePubsubPush(null)).toBeNull();
  });
});

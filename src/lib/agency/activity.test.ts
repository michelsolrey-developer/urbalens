import { describe, expect, it } from "vitest";
import { tr } from "@/i18n/dict";
import { compileTimeline, groupTitle, initialDoneAt, isOverdue, isScheduled, isSensitiveDoc, pendingReviews, type ActivityItem } from "./activity";

const now = new Date("2026-11-04T12:00:00Z");
const it_ = (o: Partial<ActivityItem>): ActivityItem => ({ id: Math.random().toString(36).slice(2), kind: "nota", body: "x", due_at: null, done_at: null, created_at: "2026-11-04T10:00:00Z", ...o });

describe("actividad · hecho o en la agenda", () => {
  it("lo que se anota después de hacerlo queda hecho; solo lo futuro queda en la agenda", () => {
    expect(initialDoneAt("nota", null, now)).toBe(now.toISOString());
    expect(initialDoneAt("visita", "2026-11-03T17:12:00Z", now)).toBe("2026-11-03T17:12:00.000Z");
    expect(initialDoneAt("visita", null, now)).toBe(now.toISOString());
    expect(initialDoneAt("tarea", "2026-11-06T10:00:00Z", now)).toBeNull();
  });
  it("una tarea programada sin hacer y con fecha pasada está vencida", () => {
    const t = it_({ kind: "tarea", due_at: "2026-11-03T10:00:00Z" });
    expect(isScheduled(t)).toBe(true);
    expect(isOverdue(t, now)).toBe(true);
    expect(isScheduled({ ...t, done_at: "2026-11-03T11:00:00Z" })).toBe(false);
  });
});

describe("actividad · línea de tiempo compacta", () => {
  it("agrupa lo automático por sección y día con un título descriptivo; lo manual va aparte", () => {
    const items = [
      it_({ kind: "sistema", actor: "ia", section: "documentacion", body: "Leído: Nota simple.", created_at: "2026-11-04T09:00:00Z" }),
      it_({ kind: "sistema", actor: "ia", section: "documentacion", body: "Leído: Cédula de habitabilidad.", created_at: "2026-11-04T09:05:00Z" }),
      it_({ kind: "nota", actor: "persona", body: "Llamada con la propietaria", created_at: "2026-11-04T09:10:00Z" }),
      it_({ kind: "sistema", actor: "ia", section: "anuncio", body: "El agente de anuncios ha preparado un anuncio nuevo.", created_at: "2026-11-04T09:20:00Z" }),
      it_({ kind: "sistema", actor: "sistema", section: "anuncio", body: "Anuncio aprobado por laura@x.com.", created_at: "2026-11-04T09:30:00Z" }),
    ];
    const t = compileTimeline(items, { docsComplete: true });
    expect(t).toHaveLength(3);
    expect(t[0]).toMatchObject({ type: "group", section: "anuncio", title: "Anuncio preparado y aprobado" });
    expect(t[1]).toMatchObject({ type: "item" });
    expect(t[2]).toMatchObject({ type: "group", section: "documentacion", title: "Documentación completa recopilada" });
    expect(compileTimeline(items.slice(0, 2))[0]).toMatchObject({ title: "Documentación recopilada: 2 documentos leídos" });
  });
});

describe("actividad · revisión", () => {
  it("los documentos con datos monetarios, personales o financieros se revisan", () => {
    expect(isSensitiveDoc("nota_simple")).toBe(true);
    expect(isSensitiveDoc("ibi")).toBe(true);
    expect(isSensitiveDoc("cee", { letra_consumo: "E", kwh_m2_ano: 120 })).toBe(false);
    expect(isSensitiveDoc("cedula", { vigencia_hasta: "2030-01-01" })).toBe(false);
    expect(isSensitiveDoc("ite", { importe_obras: 12000 })).toBe(true);
  });
  it("lista lo que espera revisión: anuncio sin aprobar, contrato redactado y documentos sensibles", () => {
    const r = pendingReviews("a1", {
      listing: { approved_at: null },
      contracts: [{ id: "c1", kind: "alquiler", status: "borrador", body: "texto" }, { id: "c2", kind: "arras", status: "borrador", body: null }, { id: "c3", kind: "arras", status: "validado", body: "t" }],
      docs: [{ id: "d1", kind: "nota_simple", needs_review: true, reviewed_at: null }, { id: "d2", kind: "cee", needs_review: false }],
      docLabel: (k) => (k === "nota_simple" ? "Nota simple" : k),
    });
    expect(r.map((x) => x.kind)).toEqual(["anuncio", "contrato", "documento"]);
    expect(r[1].href).toBe("/panel/inmuebles/a1/contratos/c1");
    expect(pendingReviews("a1", { listing: { approved_at: "2026-11-01" } })).toEqual([]);
  });
});

describe("títulos con borrados y rechazos", () => {
  const it_ = (body: string) => ({ id: body, kind: "sistema", body, due_at: null, done_at: null, actor: "sistema", section: "x", created_at: "2026-11-04T10:00:00Z" }) as never;
  it("los borrados no cuentan como multimedia añadida", () => {
    expect(groupTitle("multimedia", [it_("Archivo borrado: a.jpg.")])).toBe("Multimedia: 1 archivo borrado");
    expect(groupTitle("multimedia", [it_("Foto descrita por la IA (salón): a.jpg."), it_("Archivo borrado: b.jpg.")])).toBe("Multimedia añadida: 1 foto; 1 archivo borrado");
  });
  it("los rechazados aparecen en el título de documentación", () => {
    expect(groupTitle("documentacion", [it_("Documento rechazado y no guardado (Nota simple · x.pdf): motivo.")])).toBe("Documentación: 1 rechazado");
    expect(groupTitle("documentacion", [it_("Leído: Nota simple."), it_("Documento rechazado (Cédula): motivo.")])).toBe("Documentación recopilada: 1 documento leído, 1 rechazado");
  });
  it("en inglés", () => {
    expect(tr("Multimedia: 1 archivo borrado", "en")).toBe("Media: 1 file deleted");
    expect(tr("Documentación recopilada: 1 documento leído, 1 rechazado", "en")).toBe("Documents collected: 1 document read, 1 rejected");
  });
});

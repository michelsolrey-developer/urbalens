import { describe, expect, it } from "vitest";
import { buildApprovals, buildWorking } from "./overview-core";
import { rejectionBody } from "./doc-verify";

const now = new Date("2026-11-10T12:00:00Z");
const assets = new Map([["a", { id: "a", label: "Carrer de Verdi 34" }], ["b", { id: "b", label: "Bonavista 15" }]]);
const ago = (min: number) => new Date(now.getTime() - min * 60000).toISOString();

describe("vista general · pendiente de aprobar", () => {
  it("anuncios, contratos, documentos y rechazos recientes, lo último primero", () => {
    const r = buildApprovals({
      assets,
      listings: [{ asset_id: "a", generated_at: ago(12), warnings: ["Los 82 m² anunciados superan los 75 m² construidos del Catastro."] }],
      contracts: [{ id: "c1", asset_id: "b", kind: "arras", generated_at: ago(60), updated_at: ago(60) }],
      docs: [{ id: "d1", asset_id: "a", label: "Nota simple", created_at: ago(120) }],
      rejections: [
        { id: "r1", asset_id: "b", body: rejectionBody("Certificado energético", ["Es de otra vivienda (Gran de Gràcia 201)."], "cee.pdf"), created_at: ago(30) },
        { id: "r2", asset_id: "b", body: rejectionBody("Cédula", ["Ilegible."]), created_at: ago(60 * 24 * 9) },
        { id: "r3", asset_id: "b", body: "Nota manual", created_at: ago(5) },
      ],
    }, now);
    expect(r.map((x) => x.key)).toEqual(["anuncio:a", "rechazo:r1", "contrato:c1", "documento:d1"]);
    expect(r[0]).toMatchObject({ level: "amber", canApprove: true, text: expect.stringContaining("82 m²") });
    expect(r[1]).toMatchObject({ title: "Certificado energético rechazado", text: "cee.pdf: Es de otra vivienda (Gran de Gràcia 201). No se ha guardado." });
    expect(r[2].primary.href).toBe("/panel/inmuebles/b/contratos/c1");
  });
  it("sin avisos, el anuncio sale como informativo", () => {
    const [x] = buildApprovals({ assets, listings: [{ asset_id: "a", generated_at: ago(1), warnings: [] }], contracts: [], docs: [], rejections: [] }, now);
    expect(x.level).toBe("info");
  });
});

describe("vista general · agentes trabajando", () => {
  it("documentos de la última hora con progreso real, e informes en marcha sin número", () => {
    const w = buildWorking({
      assets,
      reports: [{ id: "b", status: "generando" }],
      files: [
        { asset_id: "a", name: "cee.pdf", status: "leido", created_at: ago(3) },
        { asset_id: "a", name: "cedula.pdf", status: "leido", created_at: ago(3) },
        { asset_id: "a", name: "nota.pdf", status: "subido", created_at: ago(2) },
        { asset_id: "a", name: "ibi.pdf", status: "subido", created_at: ago(2) },
        { asset_id: "b", name: "viejo.pdf", status: "subido", created_at: ago(200) },
      ],
    }, now);
    expect(w).toHaveLength(2);
    expect(w[0]).toMatchObject({ assetId: "a", done: 2, total: 4 });
    expect(w[0].steps.map((s) => s.state)).toEqual(["ok", "ok", "now", "todo"]);
    expect(w[1]).toMatchObject({ assetId: "b", title: "Generando el informe…", done: null });
  });
  it("si todo está leído, no hay nada trabajando", () => {
    expect(buildWorking({ assets, reports: [], files: [{ asset_id: "a", name: "x", status: "leido", created_at: ago(1) }] }, now)).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { goVerdict } from "./advisor";
import type { Check, ReportSections } from "./types";

const c = (id: string, level: Check["level"], ask?: string): Check => ({ id, title: id === "uso" ? "Uso catastral" : `Dato ${id}`, level, detail: "detalle", source: "Catastro", ask });
const sec = (checks: Check[], mercado: ReportSections["mercado"] = []): ReportSections => ({ edificio: checks, riesgos: [], futuro: [], mercado, zona: { barri: null, district: null, region: "cataluna" } });
const compra = { query: "x", kind: "compra" as const };

describe("¿Sigo adelante?", () => {
  it("con más de 3 dudas: la lista muestra 3 y dice cuántas hay en total", () => {
    const v = goVerdict(sec(["a", "b", "c", "d", "e"].map((id) => c(id, "amber"))), compra);
    expect(v.line).toMatch(/Aclara 5 cosas/);
    expect(v.against).toHaveLength(3);
    expect(v.againstTotal).toBe(5);
  });
  it("con todo en verde: adelante, con motivos a favor y documentos en el plan", () => {
    const v = goVerdict(sec([c("a", "green"), c("b", "green"), c("c", "green")]), compra);
    expect(v.level).toBe("adelante");
    expect(v.favour).toHaveLength(3);
    expect(v.next[0].text).toMatch(/^Pide: nota simple/);
  });
  it("con dudas: adelante, pero aclara; las preguntas van primero en el plan", () => {
    const v = goVerdict(sec([c("a", "amber", "¿Hay derramas aprobadas?"), c("b", "green")]), compra);
    expect(v.level).toBe("aclara");
    expect(v.next[0]).toMatchObject({ text: "¿Hay derramas aprobadas?" });
  });
  it("un problema serio: para; un problema de fondo (uso no residencial): descártalo", () => {
    expect(goVerdict(sec([c("inundacion", "red"), c("b", "green")]), compra).level).toBe("para");
    const v = goVerdict(sec([c("uso", "red")]), compra);
    expect(v.level).toBe("descarta");
    expect(v.line).toMatch(/uso catastral/);
  });
  it("alquiler en zona tensionada: siempre hay que comprobar el límite", () => {
    const v = goVerdict(sec([c("a", "green"), c("b", "green"), c("c", "green")], [{ label: "Zona de mercado residencial tensionado", value: "Sí", source: "Generalitat" }]), { query: "x", kind: "alquiler" });
    expect(v.level).toBe("aclara");
    expect(v.next.some((s) => s.href === "/alquiler")).toBe(true);
  });
  it("lo que se ve en las fotos del anuncio cuenta: una humedad seria detiene", () => {
    const v = goVerdict(sec([c("a", "green"), c("b", "green"), c("c", "green")]), compra, "es", [{ photo: 3, room: "baño", level: "red", title: "Humedad en el techo", detail: "Mancha extensa" }]);
    expect(v.level).toBe("para");
    expect(v.against[0].source).toMatch(/Foto 3 · baño/);
    expect(v.next[0].text).toMatch(/humedad en el techo/);
  });
  it("sin datos: no inventa un veredicto", () => {
    expect(goVerdict(sec([c("a", "unknown")]), compra).level).toBe("sin_datos");
  });
});

import { describe, expect, it } from "vitest";
import { ASSIGNABLE, can, isRole, minRole, ROLES } from "./roles-core";

describe("roles", () => {
  it("cada rol incluye los permisos del anterior", () => {
    expect(can("viewer", "leer")).toBe(true);
    expect(can("viewer", "escribir")).toBe(false);
    expect(can("editor", "escribir")).toBe(true);
    expect(can("editor", "aprobar")).toBe(false);
    expect(can("agent", "aprobar")).toBe(true);
    expect(can("agent", "administrar")).toBe(false);
    expect(can("admin", "administrar")).toBe(true);
    expect(can("owner", "administrar")).toBe(true);
  });
  it("los que ya eran «agent» conservan lo que hacían: escribir y aprobar", () => {
    expect(can("agent", "escribir") && can("agent", "aprobar")).toBe(true);
  });
  it("el titular no se puede repartir", () => {
    expect(ASSIGNABLE).not.toContain("owner");
  });
  it("reconoce roles y dice el mínimo para cada permiso", () => {
    expect(ROLES.every(isRole)).toBe(true);
    expect(isRole("root")).toBe(false);
    expect(minRole("leer")).toBe("viewer");
    expect(minRole("escribir")).toBe("editor");
    expect(minRole("aprobar")).toBe("agent");
    expect(minRole("administrar")).toBe("admin");
  });
});

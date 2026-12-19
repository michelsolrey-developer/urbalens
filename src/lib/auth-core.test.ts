import { describe, expect, it } from "vitest";
import { authErrorText, otpKind, passwordProblem, safeNext, MIN_PASSWORD } from "./auth-core";

describe("acceso", () => {
  it("pide contraseñas de al menos 10 caracteres", () => {
    expect(passwordProblem("corta")?.es).toContain(String(MIN_PASSWORD));
    expect(passwordProblem("una-clave-larga")).toBeNull();
    expect(passwordProblem(" con-espacio-al-inicio")).not.toBeNull();
    expect(passwordProblem("x".repeat(73))).not.toBeNull();
  });
  it("traduce los errores de Supabase a qué hacer", () => {
    expect(authErrorText("Invalid login credentials").es).toContain("¿Has olvidado la contraseña?");
    expect(authErrorText("Email not confirmed").es).toContain("confirmar");
    expect(authErrorText("User already registered").es).toContain("Ya hay una cuenta");
    expect(authErrorText("For security purposes, you can only request this after 42 seconds.").es).toContain("Espera");
    expect(authErrorText("algo raro").es).toContain("Vuelve a intentarlo");
    expect(authErrorText(null).es).toBeTruthy();
  });
  it("solo acepta tipos de enlace conocidos", () => {
    expect(otpKind("magiclink")).toBe("magiclink");
    expect(otpKind("recovery")).toBe("recovery");
    expect(otpKind("otro")).toBeNull();
    expect(otpKind(null)).toBeNull();
  });
  it("nunca vuelve a otro dominio", () => {
    expect(safeNext("/panel", "/")).toBe("/panel");
    expect(safeNext("//evil.com", "/")).toBe("/");
    expect(safeNext("https://evil.com", "/")).toBe("/");
    expect(safeNext("/\\evil.com", "/")).toBe("/");
    expect(safeNext(null, "/cuenta")).toBe("/cuenta");
  });
});

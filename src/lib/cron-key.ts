/** Clave del reloj de cada minuto en la cabecera Authorization: 64 caracteres hexadecimales, o nada. */
export function bearerKey(header: string | null): string | null {
  const m = /^Bearer ([0-9a-f]{64})$/.exec(header ?? "");
  return m ? m[1] : null;
}

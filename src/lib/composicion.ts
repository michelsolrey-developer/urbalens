/**
 * Revisión de composición: convierte medidas de la pantalla (cajas, tamaños de letra, colores) en avisos en español.
 * Es la parte pura; scripts/composicion.ts abre las páginas con Playwright, mide y llama a estas funciones.
 * Las reglas de cada página viven en datos (scripts/composicion.reglas.ts), no aquí.
 */
export type Caja = { x: number; y: number; w: number; h: number };
export type Texto = { size: number; weight: number; luminance: number };
export type Aviso = { regla: string; detalle: string };
export type Pantalla = { w: number; h: number; scrollW: number };

/** Reglas que una página puede declarar. Los selectores son CSS. */
export type Reglas = {
  /** Bloques que deben quedar centrados en horizontal. */
  centradoH?: string[];
  /** Bloque que debe quedar centrado en vertical en la pantalla (solo escritorio). */
  centradoV?: string;
  /** [arriba, abajo, máximo de px entre los dos]: p. ej. el logo pegado a su tarjeta. */
  cerca?: [string, string, number][];
  /** Bloques que deben verse enteros sin hacer scroll. */
  cabe?: string[];
  /** [principal, secundario]: el secundario pesa menos (más pequeño, más claro o más fino). */
  jerarquia?: [string, string][];
};

const r = (n: number) => Math.round(n);

export function centradoH(nombre: string, c: Caja, p: Pantalla, tol = 8): Aviso | null {
  const off = c.x + c.w / 2 - p.w / 2;
  return Math.abs(off) > tol ? { regla: "centrado horizontal", detalle: `${nombre} está ${r(Math.abs(off))} px desplazado a la ${off < 0 ? "izquierda" : "derecha"}.` } : null;
}

/** El centro del bloque no debe alejarse más del 12 % de la altura útil del centro de la pantalla. */
export function centradoV(nombre: string, c: Caja, p: Pantalla, top = 0, tol = 0.12): Aviso | null {
  const util = p.h - top;
  if (c.h >= util) return null; // si no cabe, ya lo avisa «cabe»
  const off = c.y + c.h / 2 - (top + util / 2);
  return Math.abs(off) > util * tol ? { regla: "centrado vertical", detalle: `${nombre} queda ${r(Math.abs(off))} px ${off < 0 ? "por encima" : "por debajo"} del centro de la pantalla.` } : null;
}

export function cerca(a: string, ca: Caja, b: string, cb: Caja, max: number): Aviso | null {
  const gap = cb.y - (ca.y + ca.h);
  return gap > max ? { regla: "proximidad", detalle: `Entre ${a} y ${b} hay ${r(gap)} px; lo que va junto no debería separarse más de ${max} px.` } : null;
}

export function cabe(nombre: string, c: Caja, p: Pantalla): Aviso | null {
  const sobra = c.y + c.h - p.h;
  return sobra > 0 ? { regla: "cabe sin scroll", detalle: `${nombre} se corta ${r(sobra)} px por debajo de la pantalla de ${p.w}×${p.h}.` } : null;
}

/** El secundario debe pesar menos en al menos una dimensión: tamaño, peso o luminancia (más claro). */
export function jerarquia(a: string, ta: Texto, b: string, tb: Texto): Aviso | null {
  const menor = tb.size < ta.size - 0.5 || tb.weight < ta.weight || tb.luminance > ta.luminance + 0.04;
  return menor ? null : { regla: "jerarquía", detalle: `${b} pesa lo mismo que ${a} (${tb.size}px, peso ${tb.weight}): un texto secundario debe ser más pequeño, más fino o más claro.` };
}

export function desborde(p: Pantalla): Aviso | null {
  return p.scrollW > p.w + 1 ? { regla: "desborde", detalle: `La página mide ${p.scrollW} px de ancho en una pantalla de ${p.w} px: hay scroll horizontal.` } : null;
}

/** En móvil, todo lo que se toca mide al menos 44 px de alto y de ancho. */
export function tactil(objetivos: { nombre: string; w: number; h: number }[], min = 44): Aviso[] {
  return objetivos.filter((o) => o.w < min - 0.5 || o.h < min - 0.5).map((o) => ({ regla: "zona táctil", detalle: `«${o.nombre}» mide ${r(o.w)}×${r(o.h)} px; en táctil el mínimo es ${min}×${min}.` }));
}

/** Luminancia relativa (WCAG) de un color «rgb(r, g, b)» o «rgba(...)». */
export function luminancia(color: string): number {
  const m = color.match(/[\d.]+/g);
  if (!m || m.length < 3) return 0;
  const [R, G, B] = m.slice(0, 3).map((v) => {
    const c = Number(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

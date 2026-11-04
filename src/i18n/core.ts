/**
 * Idiomas de Urbalens. El español va en las rutas de siempre; el inglés, con el prefijo /en.
 * Los textos se escriben junto al código con t("español", "English").
 */
export type Lang = "es" | "en";
export const LANGS: Lang[] = ["es", "en"];
export const isLang = (x: unknown): x is Lang => x === "es" || x === "en";
export type T = (es: string, en: string) => string;
export const makeT = (lang: Lang): T => (es, en) => (lang === "en" ? en : es);

/** Configuración regional para fechas y números. */
export const locale = (lang: Lang) => (lang === "en" ? "en-GB" : "es-ES");

const SKIP = /^\/(api|auth|_next|landing)(\/|$)/;

/** Añade /en a una ruta interna cuando el idioma es inglés. Las externas, la API y los archivos no cambian. */
export function localize(href: string, lang: Lang): string {
  if (lang === "es" || !href.startsWith("/") || href.startsWith("//") || SKIP.test(href)) return href;
  if (/^\/en(\/|$|\?|#)/.test(href)) return href;
  if (/\.[a-z0-9]{2,5}$/i.test(href.split(/[?#]/)[0])) return href;
  if (href === "/") return "/en";
  if (href.startsWith("/#") || href.startsWith("/?")) return `/en${href.slice(1)}`;
  return `/en${href}`;
}

/** Ruta sin el prefijo de idioma. */
export function stripLang(path: string): string {
  if (path === "/en") return "/";
  return path.startsWith("/en/") ? path.slice(3) : path;
}

/** La misma ruta en el otro idioma. */
export const switchHref = (path: string, to: Lang) => (to === "en" ? localize(stripLang(path), "en") : stripLang(path));

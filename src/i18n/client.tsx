"use client";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useMemo } from "react";
import { localize, makeT, stripLang, type Lang } from "./core";

const Ctx = createContext<Lang>("es");

export function LangProvider({ lang, children }: { lang: Lang; children: React.ReactNode }) {
  return <Ctx.Provider value={lang}>{children}</Ctx.Provider>;
}

export const useLang = () => useContext(Ctx);
export function useT() {
  const l = useLang();
  return useMemo(() => makeT(l), [l]);
}
/** Ruta actual sin el prefijo de idioma (para comparar con las rutas de la app). */
export function usePath() {
  return stripLang(usePathname() ?? "/");
}
/** useRouter que mantiene el idioma en push y replace. */
export function useLRouter() {
  const r = useRouter();
  const l = useLang();
  return useMemo(() => ({ ...r, push: (h: string, o?: Parameters<typeof r.push>[1]) => r.push(localize(h, l), o), replace: (h: string, o?: Parameters<typeof r.replace>[1]) => r.replace(localize(h, l), o) }), [r, l]);
}
/** history.replaceState con el idioma. */
export const useLocalize = () => { const l = useLang(); return (h: string) => localize(h, l); };

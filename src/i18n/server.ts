import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { isLang, localize, makeT, type Lang } from "./core";

/** Idioma de la petición: lo fija el proxy según la ruta (/en) o, en la API, según la página de origen. */
export async function getLang(): Promise<Lang> {
  const h = (await headers()).get("x-lang");
  if (isLang(h)) return h;
  const c = (await cookies()).get("ul_lang")?.value;
  return isLang(c) ? c : "es";
}

export async function getT() {
  return makeT(await getLang());
}

/** redirect() que mantiene el idioma. */
export async function lredirect(href: string): Promise<never> {
  redirect(localize(href, await getLang()));
}

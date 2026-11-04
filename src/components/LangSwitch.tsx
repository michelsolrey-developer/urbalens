"use client";
import NextLink from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { switchHref } from "@/i18n/core";
import { useLang } from "@/i18n/client";

/** Selector ES / EN: la misma página en el otro idioma (conserva la búsqueda y el ancla). */
export function LangSwitch({ className }: { className?: string }) {
  const lang = useLang();
  const path = usePathname() ?? "/";
  const sp = useSearchParams();
  const q = sp?.toString();
  const href = (to: "es" | "en") => `${switchHref(path, to)}${q ? `?${q}` : ""}`;
  return (
    <span className={`lang-switch${className ? ` ${className}` : ""}`} role="group" aria-label={lang === "en" ? "Language" : "Idioma"}>
      <NextLink href={href("es")} hrefLang="es" lang="es" aria-current={lang === "es" ? "true" : undefined}>ES</NextLink>
      <NextLink href={href("en")} hrefLang="en" lang="en" aria-current={lang === "en" ? "true" : undefined}>EN</NextLink>
    </span>
  );
}

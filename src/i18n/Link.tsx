"use client";
import NextLink from "next/link";
import type { ComponentProps } from "react";
import { localize } from "./core";
import { useLang } from "./client";

/** Link de Next que añade /en a las rutas internas cuando la página está en inglés. */
export default function Link({ href, ...rest }: ComponentProps<typeof NextLink>) {
  const lang = useLang();
  const h = typeof href === "string" ? localize(href, lang) : href;
  return <NextLink href={h} {...rest} />;
}

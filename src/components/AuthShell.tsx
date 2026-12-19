"use client";
import Link from "@/i18n/Link";
import { Suspense } from "react";
import { useT } from "@/i18n/client";
import { LangSwitch } from "./LangSwitch";

/** Pantalla de acceso a pantalla completa: solo el logo, el idioma y la tarjeta centrada sobre el fondo de marca. */
export function AuthShell({ children, foot }: { children: React.ReactNode; foot?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="auth-screen">
      <header className="auth-top">
        <Suspense><LangSwitch className="auth-lang" /></Suspense>
      </header>
      <main className="auth-main">
        <Link className="mark auth-mark" href="/" aria-label={t("Urbalens, ir a la página principal", "Urbalens, go to the home page")}>Urbalens<span>.</span></Link>
        <div className="auth-card">{children}</div>
        {foot && <div className="auth-foot">{foot}</div>}
      </main>
    </div>
  );
}

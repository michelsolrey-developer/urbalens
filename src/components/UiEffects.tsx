"use client";
import { useEffect } from "react";

/** Grupos de opciones con un indicador que se desliza hasta la opción elegida. */
const SEGMENTS = ".auto-tabs, .login-tabs, .sf-kind";
const PICKED = ':scope > [aria-selected="true"], :scope > [aria-checked="true"], :scope > .on';

function placeSegment(g: HTMLElement) {
  const on = g.querySelector<HTMLElement>(PICKED);
  if (!on || !on.offsetWidth) { g.classList.remove("seg-on"); return; }
  g.style.setProperty("--seg-x", `${on.offsetLeft}px`);
  g.style.setProperty("--seg-y", `${on.offsetTop}px`);
  g.style.setProperty("--seg-w", `${on.offsetWidth}px`);
  g.style.setProperty("--seg-h", `${on.offsetHeight}px`);
  if (!g.classList.contains("seg-on")) {
    // La primera vez aparece en su sitio, sin deslizarse.
    g.classList.add("seg-on", "seg-init");
    requestAnimationFrame(() => requestAnimationFrame(() => g.classList.remove("seg-init")));
  }
}

/**
 * Mejoras de interfaz que no dependen de ninguna página. Todo es progresivo: sin JavaScript,
 * la opción elegida se marca igual con su propio fondo.
 */
export function UiEffects() {
  useEffect(() => {
    let raf = 0;
    const scan = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => document.querySelectorAll<HTMLElement>(SEGMENTS).forEach(placeSegment));
    };
    scan();
    const mo = new MutationObserver(scan);
    mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected", "aria-checked", "class"] });
    window.addEventListener("resize", scan);
    document.fonts?.ready.then(scan).catch(() => {});
    return () => { mo.disconnect(); window.removeEventListener("resize", scan); cancelAnimationFrame(raf); };
  }, []);
  return null;
}

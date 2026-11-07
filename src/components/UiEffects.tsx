"use client";
import { useEffect } from "react";

/** Grupos de opciones con un indicador que se desliza hasta la opción elegida. */
const SEGMENTS = ".auto-tabs, .login-tabs, .sf-kind";
const PICKED = ':scope > [aria-selected="true"], :scope > [aria-checked="true"], :scope > .on';

/**
 * ¿Ha hidratado ya React este nodo? Next hidrata la página por partes; si tocáramos antes un nodo
 * que React aún no ha recorrido, vería atributos que no puso él. React marca cada nodo hidratado
 * con una propiedad «__react…».
 */
const hydrated = (el: Element) => Object.keys(el).some((k) => k.startsWith("__react"));
let waiting = false;

function placeSegment(g: HTMLElement) {
  if (!hydrated(g)) { waiting = true; return; }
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

/** Elementos de lista que aparecen al hacer scroll (solo los que empiezan fuera de la pantalla). */
const REVEAL = [".tbl tbody > tr", ".doclist > li", ".ld-list > li", ".sb-list > li", ".pr-list > li", ".set-grid > *", ".dc-recent > li", ".fg-item"].map((x) => `.app-content ${x}`).join(", ");

function revealer() {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce || typeof IntersectionObserver === "undefined") return { scan() {}, stop() {} };
  let batch = 0, frame = 0;
  const io = new IntersectionObserver((entries) => {
    // Los que entran a la vez, en cascada (60 ms entre cada uno, como mucho 6 escalones).
    const now = performance.now();
    if (now - frame > 120) batch = 0;
    frame = now;
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement;
      el.style.setProperty("--rv-d", `${Math.min(batch++, 6) * 60}ms`);
      el.classList.add("rv-in");
      io.unobserve(el);
    }
  }, { threshold: 0.15, rootMargin: "0px 0px -5% 0px" });
  return {
    scan() {
      const fold = window.innerHeight;
      document.querySelectorAll<HTMLElement>(REVEAL).forEach((el) => {
        if (el.dataset.rv) return;
        if (!hydrated(el)) { waiting = true; return; }
        el.dataset.rv = "1";
        if (el.getBoundingClientRect().top < fold) return;
        el.classList.add("rv");
        io.observe(el);
      });
    },
    stop() { io.disconnect(); },
  };
}

/**
 * Mejoras de interfaz que no dependen de ninguna página. Todo es progresivo: sin JavaScript,
 * la opción elegida se marca igual con su propio fondo y las listas se ven completas.
 */
export function UiEffects() {
  useEffect(() => {
    let raf = 0, retry = 0, tries = 0;
    const rv = revealer();
    const scan = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        waiting = false;
        document.querySelectorAll<HTMLElement>(SEGMENTS).forEach(placeSegment);
        rv.scan();
        // Lo que aún no estaba hidratado se vuelve a mirar en un momento (como mucho ~10 s).
        clearTimeout(retry);
        if (waiting && tries++ < 40) retry = window.setTimeout(scan, 250);
        else if (!waiting) tries = 0;
      });
    };
    const mo = new MutationObserver(scan);
    // Se empieza cuando el navegador queda libre: así React ya ha hidratado la página y no
    // encuentra atributos que no puso él.
    const start = () => {
      scan();
      mo.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-selected", "aria-checked", "class"] });
      window.addEventListener("resize", scan);
      document.fonts?.ready.then(scan).catch(() => {});
    };
    const ric = typeof window.requestIdleCallback === "function";
    const idle = ric ? window.requestIdleCallback(start, { timeout: 800 }) : setTimeout(start, 300);
    return () => {
      if (ric) window.cancelIdleCallback(idle as number); else clearTimeout(idle);
      rv.stop(); mo.disconnect(); window.removeEventListener("resize", scan); cancelAnimationFrame(raf); clearTimeout(retry);
    };
  }, []);
  return null;
}

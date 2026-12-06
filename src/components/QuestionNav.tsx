"use client";
import { useEffect, useRef, useState } from "react";
import type { Tone } from "@/lib/report/questions";

type Item = { id: string; label: string; tone: Tone; word: string };

/**
 * Índice de preguntas fijo arriba en el móvil (en escritorio está la columna lateral). Marca la pregunta que se
 * está leyendo y la mantiene a la vista dentro de la tira.
 */
export function QuestionNav({ items, label }: { items: Item[]; label: string }) {
  const [active, setActive] = useState(items[0]?.id);
  const strip = useRef<HTMLOListElement>(null);
  const nav = useRef<HTMLElement>(null);

  // Se pega justo debajo de la cabecera de la web, que cambia de alto según el ancho.
  useEffect(() => {
    const bar = document.querySelector<HTMLElement>(".bar");
    const el = nav.current;
    if (!bar || !el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => el.style.setProperty("--bar-h", `${bar.getBoundingClientRect().height}px`));
    ro.observe(bar);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter((e): e is HTMLElement => !!e);
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      const hit = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (hit) setActive(hit.target.id);
    }, { rootMargin: "-30% 0px -60% 0px" });
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [items]);

  useEffect(() => {
    const ol = strip.current;
    const a = ol?.querySelector<HTMLElement>(`[data-id="${active}"]`);
    if (!ol || !a) return;
    // Solo desplaza la tira en horizontal: scrollIntoView movería también la página.
    const left = a.offsetLeft - (ol.clientWidth - a.offsetWidth) / 2;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    ol.scrollTo({ left, behavior: reduce ? "auto" : "smooth" });
  }, [active]);

  return (
    <nav ref={nav} className="qn no-print" aria-label={label}>
      <ol ref={strip}>
        {items.map((i) => (
          <li key={i.id} data-id={i.id}>
            <a href={`#${i.id}`} aria-current={active === i.id ? "location" : undefined} onClick={() => setActive(i.id)}>
              <span className={`qn-dot ${i.tone}`} aria-hidden="true" />{i.label}<span className="rp-sr">: {i.word}</span>
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

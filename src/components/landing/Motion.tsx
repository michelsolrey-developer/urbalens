"use client";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/i18n/client";
import { locale } from "@/i18n/core";

/**
 * Activa las animaciones de entrada: todo elemento con [data-reveal] recibe la clase «in» al entrar en pantalla.
 * Sin JavaScript el contenido se ve igual (la ocultación solo se aplica cuando <html> tiene «reveal-on»).
 */
export function RevealObserver() {
  useEffect(() => {
    const root = document.documentElement;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    root.classList.add("reveal-on");
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.12 });
    document.querySelectorAll("[data-reveal]").forEach((el) => io.observe(el));
    return () => { io.disconnect(); root.classList.remove("reveal-on"); };
  }, []);
  return null;
}

/** Cifra que cuenta desde 0 al entrar en pantalla. */
export function CountUp({ value, suffix = "" }: { value: number; suffix?: string }) {
  const lang = useLang();
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(value);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setN(0);
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now(), dur = 1400;
      const tick = (t: number) => {
        const p = Math.min(1, (t - t0) / dur);
        setN(Math.round(value * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }, { threshold: 0.4 });
    io.observe(el);
    return () => io.disconnect();
  }, [value]);
  return <span ref={ref} className="num">{n.toLocaleString(locale(lang))}{suffix}</span>;
}

/** Pestañas que rotan solas cada pocos segundos hasta que el usuario elige una. */
export function useAutoTabs(count: number, ms = 4500) {
  const [i, setI] = useState(0);
  const [auto, setAuto] = useState(true);
  useEffect(() => {
    if (!auto || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % count), ms);
    return () => clearInterval(t);
  }, [auto, count, ms]);
  return { i, pick: (k: number) => { setI(k); setAuto(false); } };
}

/** Pasos con una maqueta fija al lado que cambia según el paso visible (escritorio). */
export function StickySteps({ steps, panels }: { steps: { n: string; title: string; text: string }[]; panels: React.ReactNode[] }) {
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.i));
    }, { rootMargin: "-45% 0px -45% 0px" });
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, []);
  return (
    <div className="lp-steps">
      <div className="lp-steps-list">
        {steps.map((s, i) => (
          <div key={s.n} data-i={i} ref={(el) => { refs.current[i] = el; }} className={`lp-step${active === i ? " on" : ""}`}>
            <span className="lp-step-n">{s.n}</span>
            <h3>{s.title}</h3>
            <p>{s.text}</p>
            <div className="lp-step-panel-mobile">{panels[i]}</div>
          </div>
        ))}
      </div>
      <div className="lp-steps-stage" aria-hidden="true">
        {panels.map((p, i) => <div key={i} className={`lp-stage-panel${active === i ? " on" : ""}`}>{p}</div>)}
      </div>
    </div>
  );
}

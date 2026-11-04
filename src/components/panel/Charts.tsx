"use client";
import Link from "@/i18n/Link";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { locale } from "@/i18n/core";
import { useEffect, useId, useRef, useState } from "react";
import "./charts.css";

/* Gráficos del panel: SVG propio, sin librerías. Colores por rol (--s1…--s4), validados para daltonismo. */

export type Series = { key: string; label: string; color: string };
export type ColumnRow = { key: string; label: string; short?: string; values: Record<string, number>; href?: string };

const nice = (max: number) => {
  if (max <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const n = [1, 2, 2.5, 5, 10].map((k) => k * step).find((s) => max / s <= 5) ?? step * 10;
  return Math.ceil(max / n) * n;
};
/** Formato de números en el idioma de la interfaz. */
function useFmt() { const loc = locale(useLang()); return (n: number) => n.toLocaleString(loc); }

/** Hace visible el gráfico (y arranca sus animaciones) cuando entra en pantalla. */
function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") { setOn(true); return; }
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setOn(true); io.disconnect(); } }, { threshold: 0.2 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return [ref, on] as const;
}

/** Barra con las esquinas superiores redondeadas (4 px) y la base recta sobre el eje. */
const topRounded = (x: number, y: number, w: number, h: number, r = 4) => {
  const rr = Math.min(r, w / 2, h);
  return `M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + w - rr} Q${x + w},${y} ${x + w},${y + rr} V${y + h} Z`;
};

/**
 * Columnas (apiladas si hay varias series). Tooltip al pasar o enfocar cada columna; si la fila trae
 * «href», al pulsarla se abre la lista correspondiente.
 */
export function ColumnChart({ rows, series, label, height = 220, unit = "" }: { rows: ColumnRow[]; series: Series[]; label: string; height?: number; unit?: string }) {
  const id = useId().replace(/:/g, "");
  const router = useRouter();
  const t = useT();
  const fmt = useFmt();
  const [ref, on] = useInView<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  // Ancho real del contenedor: el texto se queda a su tamaño en lugar de encogerse con el SVG.
  const [W, setW] = useState(560);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  const H = height, pl = 34, pr = 8, pt = 14, pb = 28;
  const narrow = W / rows.length < 34; // en móvil, con 12 meses, se etiqueta uno de cada dos
  const totals = rows.map((r) => series.reduce((s, x) => s + (r.values[x.key] ?? 0), 0));
  const top = nice(Math.max(...totals, 1));
  const y = (v: number) => pt + (H - pt - pb) * (1 - v / top);
  const band = (W - pl - pr) / rows.length;
  const bw = Math.min(44, band * 0.56);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((k) => k * top).filter((v, i, a) => Number.isInteger(v) || i === 0 || i === a.length - 1);
  const h = hover !== null ? rows[hover] : null;
  return (
    <div ref={ref} className={`ch${on ? " on" : ""}`}>
      <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className="ch-svg" role="img" aria-label={label}>
        <defs>{series.map((s) => (
          <linearGradient key={s.key} id={`${id}-${s.key}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={s.color} /><stop offset="1" stopColor={s.color} stopOpacity=".78" />
          </linearGradient>
        ))}</defs>
        {ticks.map((v) => <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className={v === 0 ? "base" : "grid"} /><text x={pl - 8} y={y(v) + 4} textAnchor="end">{fmt(v)}</text></g>)}
        {rows.map((r, i) => {
          const cx = pl + band * i + band / 2;
          let acc = 0;
          const segs = series.map((s) => ({ s, v: r.values[s.key] ?? 0 })).filter((x) => x.v > 0);
          return (
            <g key={r.key} className={`col${r.href ? " link" : ""}${hover === i ? " hl" : ""}${hover !== null && hover !== i ? " dim" : ""}`} style={{ ["--i" as string]: i }}
              onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)}
              onClick={() => r.href && router.push(r.href)} onKeyDown={(e) => { if (r.href && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); router.push(r.href); } }}
              tabIndex={0} role={r.href ? "link" : undefined} aria-label={`${r.label}: ${series.length > 1 ? segs.map((x) => `${x.s.label} ${x.v}`).join(", ") || "0" : totals[i]}${unit}`}>
              <rect x={cx - band / 2} y={pt} width={band} height={H - pt - pb} className="hit" />
              <g className="bars">{segs.map((x, k) => {
                const y0 = y(acc), y1 = y(acc + x.v);
                acc += x.v;
                const gap = k > 0 ? 2 : 0; // separación de 2 px entre segmentos
                const hh = Math.max(0, y0 - y1 - gap);
                return k === segs.length - 1
                  ? <path key={x.s.key} d={topRounded(cx - bw / 2, y1, bw, hh)} fill={`url(#${id}-${x.s.key})`} />
                  : <rect key={x.s.key} x={cx - bw / 2} y={y1} width={bw} height={hh} fill={`url(#${id}-${x.s.key})`} />;
              })}</g>
              {totals[i] > 0 && hover === i && <text x={cx} y={y(totals[i]) - 7} textAnchor="middle" className="val">{fmt(totals[i])}</text>}
              {(!narrow || i % 2 === rows.length % 2 || hover === i) && <text x={cx} y={H - 9} textAnchor="middle" className="xl">{r.short && band < 86 ? r.short : r.label}</text>}
            </g>
          );
        })}
      </svg>
      {h && hover !== null && (
        <div className={`ch-tip ${pl + band * hover + band / 2 > W / 2 ? "to-l" : "to-r"}`} style={{ left: pl + band * hover + band / 2 + (pl + band * hover + band / 2 > W / 2 ? -bw / 2 - 10 : bw / 2 + 10), top: Math.max(pt, Math.min(y(totals[hover]), H - pb - 90)) }} role="status">
          <b>{h.label}</b>
          {series.length > 1 ? series.map((s) => <span key={s.key}><i style={{ background: s.color }} />{s.label}<em>{fmt(h.values[s.key] ?? 0)}</em></span>) : null}
          <span className="tot">{t("Total", "Total")}<em>{fmt(totals[hover])}{unit}</em></span>
          {h.href && <small>{t("Pulsa para ver la lista", "Click to see the list")}</small>}
        </div>
      )}
      {series.length > 1 && <ul className="ch-legend">{series.map((s) => <li key={s.key}><i style={{ background: s.color }} />{s.label}</li>)}</ul>}
    </div>
  );
}

/** Barras horizontales con valor visible: embudo, motivos de pérdida, trabajo de la IA. */
export function BarList({ rows, color = "var(--s1)", label, max }: { rows: { key: string; label: string; value: number; note?: string; href?: string }[]; color?: string; label: string; max?: number }) {
  const [ref, on] = useInView<HTMLUListElement>();
  const fmt = useFmt();
  const top = Math.max(max ?? 0, ...rows.map((r) => r.value), 1);
  return (
    <ul ref={ref} className={`bl${on ? " on" : ""}`} aria-label={label}>
      {rows.map((r, i) => {
        const inner = (
          <>
            <span className="bl-l">{r.label}{r.note && <small>{r.note}</small>}</span>
            <span className="bl-t"><span className="bl-b" style={{ width: `${Math.max(r.value ? 2 : 0, (r.value / top) * 100)}%`, ["--c" as string]: color, ["--i" as string]: i }} /></span>
            <b className="bl-v">{fmt(r.value)}</b>
          </>
        );
        return <li key={r.key}>{r.href ? <Link href={r.href}>{inner}</Link> : <div>{inner}</div>}</li>;
      })}
    </ul>
  );
}

/** Barra segmentada (partes de un todo) con leyenda y recuento. */
export function SplitBar({ parts, label }: { parts: { key: string; label: string; value: number; color: string; href?: string }[]; label: string }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const fmt = useFmt();
  const total = Math.max(1, parts.reduce((s, p) => s + p.value, 0));
  return (
    <div ref={ref} className={`sb${on ? " on" : ""}`}>
      <div className="sb-bar" role="img" aria-label={`${label}: ${parts.map((p) => `${p.label} ${p.value}`).join(", ")}`}>
        {parts.filter((p) => p.value > 0).map((p, i) => <span key={p.key} style={{ flexGrow: p.value / total, ["--c" as string]: p.color, ["--i" as string]: i }} title={`${p.label}: ${p.value}`} />)}
      </div>
      <ul className="ch-legend sb-legend">{parts.map((p) => {
        const body = <><i style={{ background: p.color }} />{p.label}<b>{fmt(p.value)}</b><em>{Math.round((p.value / total) * 100)}%</em></>;
        return <li key={p.key}>{p.href ? <Link href={p.href}>{body}</Link> : body}</li>;
      })}</ul>
    </div>
  );
}

/** Número que cuenta hasta su valor al entrar en pantalla. */
export function CountUp({ value, decimals = 0, suffix = "" }: { value: number; decimals?: number; suffix?: string }) {
  const [ref, on] = useInView<HTMLSpanElement>();
  const loc = locale(useLang());
  const [n, setN] = useState(value);
  useEffect(() => {
    if (!on) return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches || value === 0) { setN(value); return; }
    let raf = 0; const t0 = performance.now(), dur = 900;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur); setN(value * (1 - Math.pow(1 - k, 3))); if (k < 1) raf = requestAnimationFrame(tick); };
    setN(0); raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, value]);
  return <span ref={ref} className="cu">{n.toLocaleString(loc, { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{suffix}</span>;
}

/** Hueco de un gráfico sin datos suficientes: dice cuándo aparecerá. */
export function ChartEmpty({ have, need, what, action }: { have: number; need: number; what: string; action?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="ch-empty">
      <div className="ch-ghost" aria-hidden="true">{[38, 62, 45, 80, 56, 70].map((h, i) => <span key={i} style={{ height: `${h}%`, ["--i" as string]: i }} />)}</div>
      <p>{t(`Aparecerá cuando tengas ${need} ${what}${have > 0 ? ` (llevas ${have})` : ""}.`, `It will appear once you have ${need} ${what}${have > 0 ? ` (you have ${have})` : ""}.`)}</p>
      {action}
      <span className="ch-prog" aria-hidden="true"><i style={{ width: `${Math.min(100, (have / need) * 100)}%` }} /></span>
    </div>
  );
}

/** Desplegable de filtro que aplica el cambio al elegir (sin botón). */
export function AutoSelect({ name, value, options, label, keep }: { name: string; value: string; options: [string, string][]; label: string; keep: Record<string, string> }) {
  const router = useRouter();
  return (
    <label>{label}
      <select name={name} value={value} onChange={(e) => { const p = new URLSearchParams(keep); if (e.target.value) p.set(name, e.target.value); else p.delete(name); router.push(`?${p}`); }}>
        {options.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </select>
    </label>
  );
}

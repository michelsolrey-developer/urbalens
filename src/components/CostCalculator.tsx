"use client";
import { useMemo, useState } from "react";
import { computeCost, type CostRow } from "@/lib/report/cost";
import { eur } from "@/lib/format";
import { useLang, useT } from "@/i18n/client";
import { locale, type Lang } from "@/i18n/core";
import { tr } from "@/i18n/dict";

const cats = (lang: Lang): [keyof CostRow, string, string][] => lang === "en"
  ? [["ibi", "Property tax", "--c1"], ["community", "Service charges", "--c2"], ["energy", "Energy", "--c3"], ["waste", "Waste", "--c4"], ["levy", "Levies", "--c5"]]
  : [["ibi", "IBI", "--c1"], ["community", "Comunidad", "--c2"], ["energy", "Energía", "--c3"], ["waste", "Residuos", "--c4"], ["levy", "Derramas", "--c5"]];

function Chart({ rows, lang }: { rows: CostRow[]; lang: Lang }) {
  const CATS = cats(lang);
  const W = 640, H = 220, pl = 52, pr = 8, pt = 10, pb = 28;
  const totals = rows.map((r) => CATS.reduce((a, [k]) => a + r[k], 0));
  const max = Math.max(...totals, 1);
  const step = max > 8000 ? 4000 : max > 4000 ? 2000 : 1000;
  const top = Math.ceil(max / step) * step;
  const y = (v: number) => pt + (H - pt - pb) * (1 - v / top);
  const bw = (W - pl - pr) / rows.length;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ minWidth: 420, display: "block" }} role="img" aria-label={lang === "en" ? "Annual cost by category" : "Coste anual por categoría"}>
      {ticks.map((v) => (
        <g key={v}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} stroke="var(--line)" /><text x={pl - 6} y={y(v) + 4} textAnchor="end" fontSize="11" fill="var(--muted)">{v.toLocaleString(locale(lang))}</text></g>
      ))}
      {rows.map((r, i) => {
        let acc = 0;
        const x = pl + i * bw + bw * 0.18, w = bw * 0.64;
        return (
          <g key={i}>
            {CATS.map(([k, label, color]) => {
              const v = r[k];
              if (v <= 0) return null;
              const y1 = y(acc + v), h = y(acc) - y1;
              acc += v;
              return <rect key={k} x={x} y={y1} width={w} height={Math.max(h, 0)} fill={`var(${color})`}><title>{`${lang === "en" ? "Year" : "Año"} ${i + 1} · ${label}: ${eur(v, lang)}`}</title></rect>;
            })}
            <text x={x + w / 2} y={H - 10} textAnchor="middle" fontSize="11" fill="var(--muted)">{i + 1}</text>
          </g>
        );
      })}
    </svg>
  );
}

export function CostCalculator({ initialPrice, usefulM2, eurPerKwh, kwhPerM2Year, energyNote }: { initialPrice: number; usefulM2: number; eurPerKwh?: number; kwhPerM2Year?: number; energyNote?: string }) {
  const t = useT();
  const lang = useLang();
  const CATS = cats(lang);
  const e = (n: number) => eur(n, lang);
  const [price, setPrice] = useState(initialPrice);
  const [years, setYears] = useState(10);
  const [kwh, setKwh] = useState(eurPerKwh ? Math.round(eurPerKwh * 1000) / 1000 : 0.2);
  const [infl, setInfl] = useState(2.5);
  const [community, setCommunity] = useState(60);
  const c = useMemo(() => computeCost({ price, usefulM2, years, eurPerKwh: kwh, kwhPerM2Year, inflationPct: infl, communityMonthly: community }), [price, usefulM2, years, kwh, kwhPerM2Year, infl, community]);

  return (
    <div className="split">
      <div className="card ctrl">
        <label className="field" htmlFor="c-price">{t("Precio de compra (€)", "Purchase price (€)")}<input id="c-price" className="input" type="number" step={1000} min={0} value={price} onChange={(e) => setPrice(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="c-years">{t("Horizonte:", "Horizon:")} <b>{years} {t("años", "years")}</b><input id="c-years" type="range" min={3} max={15} value={years} onChange={(e) => setYears(+e.target.value)} /></label>
        <label className="field" htmlFor="c-comm">{t("Comunidad (€/mes)", "Service charges (€/month)")}<input id="c-comm" className="input" type="number" min={0} value={community} onChange={(e) => setCommunity(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="c-kwh">{t("Energía (€/kWh)", "Energy (€/kWh)")}<input id="c-kwh" className="input" type="number" step={0.01} min={0} value={kwh} onChange={(e) => setKwh(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="c-infl">{t("Subida anual de gastos (%)", "Annual cost increase (%)")}<input id="c-infl" className="input" type="number" step={0.5} min={0} value={infl} onChange={(e) => setInfl(+e.target.value || 0)} /></label>
      </div>
      <div className="card" style={{ padding: 18 }}>
        <div className="eyebrow">{t(`Coste total en ${years} años`, `Total cost over ${years} years`)}</div>
        <div className="big num">{e(c.total)}</div>
        <div className="muted" style={{ fontSize: 13 }}>{t("Precio + entrada", "Price + purchase costs")} {e(c.entry)} + {t("gastos de vivir", "running costs")} {e(c.runningTotal)} ({e(c.runningTotal / years / 12)} {t("al mes de media", "a month on average")})</div>
        <div className="chart"><Chart rows={c.rows} lang={lang} /></div>
        <div className="legend">{CATS.map(([k, l, col]) => <span key={k}><i style={{ background: `var(${col})` }} />{l}</span>)}</div>
        <table className="breakdown"><tbody>
          <tr><td>{t("ITP", "Transfer tax (ITP)")}</td><td>{e(c.itp)}</td></tr>
          <tr><td>{t("Notaría, registro y gestoría", "Notary, registry and agency fees")}</td><td>{e(c.closing)}</td></tr>
          {CATS.map(([k, l]) => <tr key={k}><td>{l}</td><td>{e(c.running[k])}</td></tr>)}
        </tbody></table>
        {(c.assumptions.length > 0 || energyNote) && <ul className="muted" style={{ fontSize: 12.5, paddingLeft: 18 }}>{energyNote && <li>{energyNote}</li>}{c.assumptions.map((a) => <li key={a}>{tr(a, lang)}</li>)}</ul>}
      </div>
    </div>
  );
}

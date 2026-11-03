"use client";
import { useMemo, useState } from "react";
import { fitScore, PRIORITIES, type Neighborhood, type Priority } from "@/lib/neighborhoods";
import { eur } from "@/lib/format";

export function Explorer({ data }: { data: Neighborhood[] }) {
  const [mode, setMode] = useState<"buy" | "rent">("buy");
  const [budget, setBudget] = useState(400000);
  const [m2, setM2] = useState(70);
  const [prios, setPrios] = useState<Priority[]>(["quiet", "notourist"]);
  const illustrative = data.some((n) => n.metrics_source === "ilustrativo");

  const scored = useMemo(() => data.map((n) => ({ n, ...fitScore(n, prios, mode, budget, m2) })), [data, prios, mode, budget, m2]);
  const top = [...scored].sort((a, b) => b.score - a.score).slice(0, 5);
  const grid = Array.from({ length: 20 }, (_, i) => scored.find((x) => x.n.grid_col === i % 5 && x.n.grid_row === Math.floor(i / 5)));

  const toggle = (p: Priority) => setPrios((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  return (
    <div className="split" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1.1fr)" }}>
      <div className="card ctrl">
        <div className="prio" role="group" aria-label="Quiero">
          <button type="button" className="toggle" aria-pressed={mode === "buy"} onClick={() => { setMode("buy"); setBudget(400000); }}>Comprar</button>
          <button type="button" className="toggle" aria-pressed={mode === "rent"} onClick={() => { setMode("rent"); setBudget(1400); }}>Alquilar</button>
        </div>
        <label className="field" htmlFor="bud">{mode === "buy" ? "Presupuesto de compra (€)" : "Renta máxima al mes (€)"}<input id="bud" className="input" type="number" min={0} value={budget} onChange={(e) => setBudget(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="m2">Superficie que buscas (m²)<input id="m2" className="input" type="number" min={20} value={m2} onChange={(e) => setM2(+e.target.value || 0)} /></label>
        <div><div className="eyebrow" style={{ marginBottom: 8 }}>Me importa</div>
          <div className="prio">{PRIORITIES.map(([k, l]) => <button key={k} type="button" className="toggle" aria-pressed={prios.includes(k)} onClick={() => toggle(k)}>{l}</button>)}</div>
        </div>
        {illustrative && <p className="muted" style={{ fontSize: 12.5, margin: 0 }}>Datos de barrio ilustrativos mientras se completa la ingesta de ruido, pisos turísticos, equipamientos y precios.</p>}
      </div>
      <div className="card" style={{ padding: 18 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>Encaje por barrio</div>
        <div className="carto" role="img" aria-label="Mapa esquemático de barrios coloreado por encaje">
          {grid.map((x, i) => x ? (
            <div key={i} className="tile" title={`${x.n.name}: ${Math.round(x.score * 100)}%`}
              style={{ background: `color-mix(in srgb, var(--accent) ${Math.round(x.score * 85)}%, var(--soft))`, color: x.score > 0.55 ? "var(--on-accent)" : "var(--ink)" }}>
              <b>{x.n.name}</b><span className="num">{Math.round(x.score * 100)}%</span>
            </div>
          ) : <div key={i} className="tile empty" />)}
        </div>
        <ol className="rank">
          {top.map((x, i) => (
            <li key={x.n.id}>
              <span className="pos">{i + 1}</span>
              <div style={{ minWidth: 0 }}>
                <b>{x.n.name}</b>
                <div className="meter"><i style={{ width: `${Math.round(x.score * 100)}%` }} /></div>
                <div className="muted" style={{ fontSize: 12.5 }}>{x.n.metrics.noise_night_db} dB de noche · {x.n.metrics.tourist_pct}% pisos turísticos · ≈ {eur(x.cost)}{mode === "rent" ? " /mes" : ""}{x.fits ? "" : " · fuera de presupuesto"}</div>
              </div>
              <span className="num" style={{ fontWeight: 600 }}>{Math.round(x.score * 100)}%</span>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}

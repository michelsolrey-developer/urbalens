"use client";
import { useMemo, useState } from "react";
import { checkRent, type RentInput } from "@/lib/report/rent";
import { eur } from "@/lib/format";

type Item = { id: number; name: string; indexEurM2: number; avgEurM2: number; source: string };

export function RentChecker({ items }: { items: Item[] }) {
  const [nb, setNb] = useState(items.find((i) => i.name === "Sants")?.id ?? items[0]?.id);
  const [m2, setM2] = useState(65);
  const [rent, setRent] = useState(1350);
  const [contract, setContract] = useState<RentInput["contract"]>("habitual");
  const [owner, setOwner] = useState<RentInput["owner"]>("gran");
  const [prev, setPrev] = useState<string>("");
  const item = items.find((i) => i.id === nb);

  const r = useMemo(() => item ? checkRent({ usefulM2: m2, askedRent: rent, indexEurM2: item.indexEurM2, contract, owner, previousRent: prev ? +prev : undefined }) : null, [item, m2, rent, contract, owner, prev]);
  if (!item || !r) return <p className="muted">Aún no hay índice cargado.</p>;
  const pos = (v: number) => Math.max(2, Math.min(98, (v / (r.limit * 1.6)) * 100));

  return (
    <div className="split">
      <div className="card ctrl">
        <label className="field" htmlFor="nb">Barrio<select id="nb" className="input" value={nb} onChange={(e) => setNb(+e.target.value)}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="field" htmlFor="m2r">Metros útiles (de la cédula)<input id="m2r" className="input" type="number" min={15} value={m2} onChange={(e) => setM2(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="rent">Renta que te piden (€/mes)<input id="rent" className="input" type="number" min={0} step={10} value={rent} onChange={(e) => setRent(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="ct">Tipo de contrato<select id="ct" className="input" value={contract} onChange={(e) => setContract(e.target.value as RentInput["contract"])}><option value="habitual">Vivienda habitual</option><option value="temporada">Temporada</option></select></label>
        <label className="field" htmlFor="ow">Propietario<select id="ow" className="input" value={owner} onChange={(e) => setOwner(e.target.value as RentInput["owner"])}><option value="gran">Gran tenedor (5 o más viviendas)</option><option value="pequeno">Pequeño propietario</option><option value="desconocido">No lo sé</option></select></label>
        <label className="field" htmlFor="pv">Renta del contrato anterior (€/mes, opcional)<input id="pv" className="input" type="number" min={0} value={prev} onChange={(e) => setPrev(e.target.value)} /></label>
      </div>
      <div className="card" style={{ padding: 20 }} aria-live="polite">
        <div className="eyebrow">Resultado</div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <span className={`chip ${r.over > 0 ? "no" : "ok"}`}><i />{r.over > 0 ? "Por encima del límite" : "Dentro del límite"}</span>
          <span className="muted" style={{ fontSize: 13 }}>{r.basis === "indice" ? "Límite: índice de referencia" : "Límite: renta del contrato anterior"}</span>
        </div>
        <div className="big num" style={{ marginTop: 8 }}>{r.over > 0 ? `+${eur(r.over)} /mes` : `${eur(-r.over)} de margen`}</div>
        <div className="muted">{r.over > 0 ? `Un ${r.overPct}% por encima. En un año serían ${eur(r.overYear)} de más.` : "La renta pedida no supera el límite."}</div>
        <div className="gauge" aria-hidden="true"><div className="lim" style={{ left: `${pos(r.limit)}%` }} /><div className="mk" style={{ left: `${pos(rent)}%` }} /></div>
        <div className="legend"><span><i style={{ background: "var(--accent)" }} />Límite {eur(r.limit)}</span><span><i style={{ background: "var(--ink)" }} />Te piden {eur(rent)}</span><span>Media del barrio ≈ {eur(item.avgEurM2 * m2)}</span></div>
        <ul className="issues" style={{ marginTop: 16 }}>{r.notes.map((n) => <li key={n}><span className="dot amber" /><span>{n}</span></li>)}</ul>
        <div className="disc">Fuente del índice: {item.source}. Es información, no asesoramiento jurídico.</div>
      </div>
    </div>
  );
}

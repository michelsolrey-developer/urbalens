"use client";
import { useMemo, useState } from "react";
import { checkRent, type RentInput } from "@/lib/report/rent";
import { eur } from "@/lib/format";
import { useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";

type Item = { id: number; name: string; indexEurM2: number; avgEurM2: number; source: string };

/** «el Poblenou» y «Poblenou» son el mismo barrio. */
const plain = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/^(el|la|els|les)\s+|^l'/, "").trim();

/** `initial` llega del informe (barrio, metros y renta) para no tener que escribirlo otra vez. */
export function RentChecker({ items, initial = {} }: { items: Item[]; initial?: { barrio?: string; m2?: number; rent?: number } }) {
  const t = useT();
  const lang = useLang();
  const e = (n: number) => eur(n, lang);
  const [nb, setNb] = useState((initial.barrio && items.find((i) => plain(i.name) === plain(initial.barrio!))?.id) || (items.find((i) => i.name === "Sants")?.id ?? items[0]?.id));
  const [m2, setM2] = useState(initial.m2 ?? 65);
  const [rent, setRent] = useState(initial.rent ?? 1350);
  const [contract, setContract] = useState<RentInput["contract"]>("habitual");
  const [owner, setOwner] = useState<RentInput["owner"]>("gran");
  const [prev, setPrev] = useState<string>("");
  const item = items.find((i) => i.id === nb);

  const r = useMemo(() => item ? checkRent({ usefulM2: m2, askedRent: rent, indexEurM2: item.indexEurM2, contract, owner, previousRent: prev ? +prev : undefined }) : null, [item, m2, rent, contract, owner, prev]);
  if (!item || !r) return <p className="muted">{t("Aún no hay índice cargado.", "No index loaded yet.")}</p>;
  const pos = (v: number) => Math.max(2, Math.min(98, (v / (r.limit * 1.6)) * 100));

  return (
    <div className="split">
      <div className="card ctrl">
        <label className="field" htmlFor="nb">{t("Barrio", "Neighbourhood")}<select id="nb" className="input" value={nb} onChange={(e) => setNb(+e.target.value)}>{items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}</select></label>
        <label className="field" htmlFor="m2r">{t("Metros útiles (de la cédula)", "Usable m² (from the habitability certificate)")}<input id="m2r" className="input" type="number" min={15} value={m2} onChange={(e) => setM2(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="rent">{t("Renta que te piden (€/mes)", "Rent you are asked for (€/month)")}<input id="rent" className="input" type="number" min={0} step={10} value={rent} onChange={(e) => setRent(+e.target.value || 0)} /></label>
        <label className="field" htmlFor="ct">{t("Tipo de contrato", "Contract type")}<select id="ct" className="input" value={contract} onChange={(e) => setContract(e.target.value as RentInput["contract"])}><option value="habitual">{t("Vivienda habitual", "Main residence")}</option><option value="temporada">{t("Temporada", "Seasonal")}</option></select></label>
        <label className="field" htmlFor="ow">{t("Propietario", "Landlord")}<select id="ow" className="input" value={owner} onChange={(e) => setOwner(e.target.value as RentInput["owner"])}><option value="gran">{t("Gran tenedor (5 o más viviendas)", "Large landlord (5+ homes)")}</option><option value="pequeno">{t("Pequeño propietario", "Small landlord")}</option><option value="desconocido">{t("No lo sé", "I don't know")}</option></select></label>
        <label className="field" htmlFor="pv">{t("Renta del contrato anterior (€/mes, opcional)", "Previous contract rent (€/month, optional)")}<input id="pv" className="input" type="number" min={0} value={prev} onChange={(e) => setPrev(e.target.value)} /></label>
      </div>
      <div className="card" style={{ padding: 20 }} aria-live="polite">
        <div className="eyebrow">{t("Resultado", "Result")}</div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginTop: 8 }}>
          <span className={`chip ${r.over > 0 ? "no" : "ok"}`}><i />{r.over > 0 ? t("Por encima del límite", "Above the cap") : t("Dentro del límite", "Within the cap")}</span>
          <span className="muted t-13">{r.basis === "indice" ? t("Límite: índice de referencia", "Cap: reference index") : t("Límite: renta del contrato anterior", "Cap: previous contract rent")}</span>
        </div>
        <div className="big num" style={{ marginTop: 8 }}>{r.over > 0 ? `+${e(r.over)} ${t("/mes", "/month")}` : `${e(-r.over)} ${t("de margen", "below the cap")}`}</div>
        <div className="muted">{r.over > 0 ? t(`Un ${r.overPct}% por encima. En un año serían ${e(r.overYear)} de más.`, `${r.overPct}% above. Over a year that is ${e(r.overYear)} too much.`) : t("La renta pedida no supera el límite.", "The rent asked does not exceed the cap.")}</div>
        <div className="gauge" aria-hidden="true"><div className="lim" style={{ left: `${pos(r.limit)}%` }} /><div className="mk" style={{ left: `${pos(rent)}%` }} /></div>
        <div className="legend"><span><i style={{ background: "var(--accent)" }} />{t("Límite", "Cap")} {e(r.limit)}</span><span><i style={{ background: "var(--ink)" }} />{t("Te piden", "Asked")} {e(rent)}</span><span>{t("Media del barrio", "Neighbourhood average")} ≈ {e(item.avgEurM2 * m2)}</span></div>
        <ul className="issues" style={{ marginTop: 16 }}>{r.notes.map((n) => <li key={n}><span className="dot amber" /><span>{tr(n, lang)}</span></li>)}</ul>
        <div className="disc">{t("Fuente del índice:", "Index source:")} {tr(item.source, lang)}. {t("Es información, no asesoramiento jurídico.", "This is information, not legal advice.")}</div>
      </div>
    </div>
  );
}

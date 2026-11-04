"use client";
import { useLRouter as useRouter } from "@/i18n/client";
import { useEffect, useRef, useState } from "react";
import type { Candidate } from "@/lib/agency/assistant-core";
import { useLang, useT } from "@/i18n/client";
import { tr, trUnit, trUse } from "@/i18n/dict";

type Found = { address: string | null; parcelRef: string; candidates: Candidate[]; suggestedRef: string | null };

const fmtRc = (rc: string) => rc.length === 20 ? `${rc.slice(0, 7)} ${rc.slice(7, 14)} ${rc.slice(14, 18)} ${rc.slice(18)}` : rc;

/**
 * Buscador de la portada en dos pasos: 1) dirección → finca e inmuebles del Catastro;
 * 2) la persona elige la vivienda y confirma su referencia catastral → informe.
 */
export function SearchForm() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState<"locate" | "report" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [extra, setExtra] = useState<{ price?: string; advertisedM2?: string }>({});
  const [ref, setRef] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [kind, setKind] = useState<"compra" | "alquiler">("compra");
  const [filter, setFilter] = useState("");
  const box = useRef<HTMLDivElement>(null);
  // La vivienda que coincide con planta y puerta puede quedar abajo en la lista: la mostramos.
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>(".sf-unit.on");
    if (box.current && el) box.current.scrollTop = el.offsetTop - box.current.offsetTop - 8;
  }, [found]);

  async function locate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = Object.fromEntries([...new FormData(e.currentTarget).entries()].map(([k, v]) => [k, String(v).trim()]).filter(([, v]) => v));
    setBusy("locate"); setError(null); setFound(null); setOk(false);
    setExtra({ price: f.price, advertisedM2: f.advertisedM2 });
    try {
      const res = await fetch("/api/reports/locate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: f.query, floor: f.floor, door: f.door }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t("No encontramos esa dirección.", "We couldn't find that address."));
      setFound(json); setRef(json.suggestedRef);
    } catch (err) {
      setError(err instanceof Error ? tr(err.message, lang) : t("Error inesperado.", "Unexpected error."));
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    if (!ref) return;
    setBusy("report"); setError(null);
    try {
      const body = { ref, confirmed: true, kind, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) };
      const res = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t("No hemos podido generar el informe.", "We couldn't generate the report."));
      router.push(`/informe/${json.id}`);
    } catch (err) {
      setError(err instanceof Error ? tr(err.message, lang) : t("Error inesperado.", "Unexpected error."));
      setBusy(null);
    }
  }

  const list = found?.candidates.filter((c) => !filter || `${c.label} ${c.ref}`.toLowerCase().includes(filter.toLowerCase())) ?? [];
  const sede = found ? `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCListaBienes.aspx?rc1=${found.parcelRef.slice(0, 7)}&rc2=${found.parcelRef.slice(7, 14)}` : "";

  return (
    <div className="search" id="informe">
      <form onSubmit={locate} className="search-form">
        <div className="row">
          <input className="input" name="query" required minLength={5} autoComplete="street-address"
            placeholder={t("Calle y número, Barcelona · o referencia catastral", "Street and number, Barcelona · or cadastral reference")} aria-label={t("Dirección o referencia catastral", "Address or cadastral reference")} onChange={() => found && setFound(null)} />
          <button className="btn acc" type="submit" disabled={!!busy}>{busy === "locate" ? t("Buscando en el Catastro…", "Searching the Cadastre…") : t("Conocer este piso", "Check this flat")}</button>
        </div>
        <details>
          <summary>{t("Afinar: planta, puerta, precio y metros del anuncio", "Refine: floor, door, price and advertised floor area")}</summary>
          <div className="extra">
            <label className="field">{t("Planta", "Floor")}<input className="input" name="floor" placeholder="3" /></label>
            <label className="field">{t("Puerta", "Door")}<input className="input" name="door" placeholder="1" /></label>
            <label className="field">{t("Precio (€)", "Price (€)")}<input className="input" name="price" inputMode="numeric" placeholder="389000" /></label>
            <label className="field">{t("m² del anuncio", "Advertised m²")}<input className="input" name="advertisedM2" inputMode="numeric" placeholder="75" /></label>
          </div>
        </details>
      </form>

      {found && (
        <div className="card sf-verify">
          <div>
            <div className="eyebrow">{t("Finca encontrada en el Catastro", "Building found in the Cadastre")}</div>
            <b className="sf-addr">{found.address ?? t("Finca", "Building")}</b>
            <span className="muted sf-parcel">{t("Parcela", "Plot")} {found.parcelRef}</span>
          </div>
          {found.candidates.length > 1 && (
            <>
              <div className="sf-head">
                <span>{t("Elige tu vivienda", "Choose your home")} ({found.candidates.length} {t("inmuebles", "units")})</span>
                {found.candidates.length > 6 && <input className="input" placeholder={t("Filtrar: planta 3, puerta 1…", "Filter: floor 3, door 1…")} value={filter} onChange={(e) => setFilter(e.target.value)} aria-label={t("Filtrar inmuebles", "Filter units")} />}
              </div>
              <div ref={box} className="sf-units" role="radiogroup" aria-label={t("Elige la vivienda", "Choose the home")}>
                {list.map((c) => (
                  <label key={c.ref} className={`sf-unit${ref === c.ref ? " on" : ""}`}>
                    <input type="radio" name="unit" checked={ref === c.ref} onChange={() => { setRef(c.ref); setOk(false); }} />
                    <span><b>{trUnit(c.label, lang)}</b><small>{[trUse(c.use, lang), c.builtM2 ? `${c.builtM2} m²` : null, c.yearBuilt].filter(Boolean).join(" · ")}</small></span>
                    {c.ref === found.suggestedRef && <em>{t("coincide", "match")}</em>}
                  </label>
                ))}
              </div>
            </>
          )}
          {ref ? (
            <div className="sf-rc">
              <span className="eyebrow">{t("Referencia catastral", "Cadastral reference")}</span>
              <code>{fmtRc(ref)}</code>
              <label className="sf-check">
                <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
                <span>{t("He comprobado que es la vivienda que busco (anuncio, nota simple o ficha del Catastro).", "I have checked this is the home I'm looking for (listing, registry extract or Cadastre record).")}</span>
              </label>
              <div className="sf-kind" role="radiogroup" aria-label={t("Operación", "Transaction")}>
                {(["compra", "alquiler"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "compra" ? t("Voy a comprar", "I'm buying") : t("Voy a alquilar", "I'm renting")}</button>)}
              </div>
              <div className="sf-actions">
                <button className="btn acc" type="button" disabled={!ok || !!busy} onClick={generate}>{busy === "report" ? t("Consultando más de 20 fuentes…", "Checking 20+ sources…") : t("Ver el informe", "See the report")}</button>
                <a className="btn ghost" href={sede} target="_blank" rel="noreferrer">{t("Ver en la Sede del Catastro", "View on the Cadastre website")}</a>
              </div>
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>{t("Elige la vivienda para ver su referencia catastral.", "Choose the home to see its cadastral reference.")}</p>}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

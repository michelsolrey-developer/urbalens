"use client";
import { GenProgress } from "@/components/GenProgress";
import { track } from "@/lib/funnel";
import { useLRouter as useRouter } from "@/i18n/client";
import { useEffect, useRef, useState } from "react";
import type { Candidate } from "@/lib/agency/assistant-core";
import { useLang, useT } from "@/i18n/client";
import { tr, trUnit, trUse } from "@/i18n/dict";
import { useDictation } from "@/components/panel/useDictation";
import { readableAddress } from "@/lib/report/address";
import { miles } from "@/lib/sources/valor-tasado";
import { describe, needsHelp, parseRequest, type ParsedRequest } from "@/lib/report/request-parse";

type Found = { address: string | null; parcelRef: string; candidates: Candidate[]; suggestedRef: string | null };

const fmtRc = (rc: string) => rc.length === 20 ? `${rc.slice(0, 7)} ${rc.slice(7, 14)} ${rc.slice(14, 18)} ${rc.slice(18)}` : rc;

type Fields = { floor: string; door: string; price: string; advertisedM2: string };
const EMPTY: Fields = { floor: "", door: "", price: "", advertisedM2: "" };

/**
 * Buscador de la portada en dos pasos: 1) dirección → finca e inmuebles del Catastro;
 * 2) la persona elige la vivienda y confirma su referencia catastral → informe.
 * La petición se puede escribir, dictar o elegir: «Mallorca 220, 3º 1ª, 389.000 €» rellena planta, puerta y precio.
 */
export function SearchForm() {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [busy, setBusy] = useState<"locate" | "report" | null>(null);
  const [ready, setReady] = useState(false);
  const [noPhoto, setNoPhoto] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [found, setFound] = useState<Found | null>(null);
  const [extra, setExtra] = useState<{ price?: string; advertisedM2?: string }>({});
  const [text, setText] = useState("");
  const [fields, setFields] = useState<Fields>(EMPTY);
  const [more, setMore] = useState(false);
  const [heard, setHeard] = useState<string[]>([]);
  const [ask, setAsk] = useState<string | null>(null);
  const dict = useDictation(lang, (said) => { setText((v) => (v ? `${v} ${said}` : said)); setFound(null); });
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

  /** Lee lo escrito o dictado: dirección aparte, y planta, puerta, precio, metros y operación a sus campos. */
  async function understand(raw: string): Promise<ParsedRequest> {
    let p = parseRequest(raw);
    if (needsHelp(p)) {
      const res = await fetch("/api/reports/understand", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text: raw }) }).catch(() => null);
      const json = res?.ok ? await res.json().catch(() => null) : null;
      if (json?.query) p = { ...p, ...Object.fromEntries(Object.entries(json).filter(([, v]) => v)) } as ParsedRequest;
      setAsk(json?.missing ?? null);
    } else setAsk(null);
    return p;
  }

  async function locate(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (dict.listening) dict.stop();
    setBusy("locate"); setError(null); setFound(null); setOk(false);
    try {
      const p = await understand(text.trim());
      const f: Fields = { floor: p.floor ?? fields.floor, door: p.door ?? fields.door, price: p.price ?? fields.price, advertisedM2: p.advertisedM2 ?? fields.advertisedM2 };
      if (p.kind) setKind(p.kind);
      setFields(f);
      setHeard(describe({ ...p, ...f, kind: p.kind }, lang));
      if (p.query !== text.trim()) setText(p.query);
      if (Object.values(f).some(Boolean)) setMore(true);
      setExtra({ price: f.price || undefined, advertisedM2: f.advertisedM2 || undefined });
      if (p.query.length < 5) throw new Error(t("Falta la dirección: calle y número, o la referencia catastral.", "The address is missing: street and number, or the cadastral reference."));
      const res = await fetch("/api/reports/locate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: p.query, floor: f.floor || undefined, door: f.door || undefined }) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t("No encontramos esa dirección.", "We couldn't find that address."));
      setNoPhoto(false); setFound(json); setRef(json.suggestedRef);
      track("buscar_ok", { kind });
    } catch (err) {
      track("buscar_error", { kind });
      setError(err instanceof Error ? tr(err.message, lang) : t("Error inesperado.", "Unexpected error."));
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    if (!ref) return;
    setBusy("report"); setError(null);
    const started = performance.now();
    try {
      const body = { ref, confirmed: true, kind, ...Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) };
      const res = await fetch("/api/reports", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? t("No hemos podido generar el informe.", "We couldn't generate the report."));
      // Un instante para ver las fuentes marcadas antes de abrir el informe (nada si se prefiere menos movimiento).
      track("informe_generado", { kind, ms: performance.now() - started });
      setReady(true);
      const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
      setTimeout(() => router.push(`/informe/${json.id}`), calm ? 0 : 550);
    } catch (err) {
      track("informe_error", { kind, ms: performance.now() - started });
      setError(err instanceof Error ? tr(err.message, lang) : t("Error inesperado.", "Unexpected error."));
      setBusy(null);
    }
  }

  const list = found?.candidates.filter((c) => !filter || `${c.label} ${c.ref}`.toLowerCase().includes(filter.toLowerCase())) ?? [];
  const sede = found ? `https://www1.sedecatastro.gob.es/CYCBienInmueble/OVCListaBienes.aspx?rc1=${found.parcelRef.slice(0, 7)}&rc2=${found.parcelRef.slice(7, 14)}` : "";

  return (
    <div className="search" id="informe">
      <form onSubmit={locate} className="search-form">
        <div className="sf-kind" role="radiogroup" aria-label={t("Operación", "Transaction")}>
          {(["compra", "alquiler"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "on" : ""} onClick={() => setKind(k)}>{k === "compra" ? t("Voy a comprar", "I'm buying") : t("Voy a alquilar", "I'm renting")}</button>)}
        </div>
        <div className="row">
          <div className={`sf-say${dict.listening ? " on" : ""}`}>
            <input className="input" name="query" required minLength={5} autoComplete="street-address" value={dict.listening && dict.interim ? `${text} ${dict.interim}`.trim() : text}
              placeholder={t("Escribe o dicta: Mallorca 220, Barcelona, 3º 1ª, 389.000 €", "Type or speak: Mallorca 220, Barcelona, 3rd 1st, €389,000")} aria-label={t("Dirección o referencia catastral, con planta, puerta y precio si quieres", "Address or cadastral reference, with floor, door and price if you like")}
              onChange={(e) => { setText(e.target.value); if (found) setFound(null); }} />
            {dict.supported && (
              <button type="button" className="sf-mic" onClick={dict.listening ? dict.stop : dict.start} aria-pressed={dict.listening} aria-label={dict.listening ? t("Dejar de escuchar", "Stop listening") : t("Dictar la dirección", "Speak the address")} title={dict.listening ? t("Dejar de escuchar", "Stop listening") : t("Dictar", "Speak")}>
                {dict.listening
                  ? <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" /></svg>
                  : <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>}
              </button>
            )}
          </div>
          <button className="btn acc" type="submit" disabled={!!busy}>{busy === "locate" ? t("Buscando en el Catastro…", "Searching the Cadastre…") : t("Conocer este piso", "Check this flat")}</button>
        </div>
        {dict.listening && <p className="sf-hint" role="status">{t("Te escuchamos. Di la calle, el número, la planta y la puerta; si quieres, el precio.", "Listening. Say the street, number, floor and door, and the price if you like.")}</p>}
        {dict.error && <p className="sf-hint">{dict.error === "permiso" ? t("El navegador no deja usar el micrófono. Puedes escribirlo.", "The browser won't allow the microphone. You can type it.") : t("No hemos podido escucharte. Puedes escribirlo.", "We couldn't hear you. You can type it.")}</p>}
        {!!heard.length && !dict.listening && <p className="sf-heard"><span>{t("Entendido:", "Understood:")}</span> {heard.map((h) => <b key={h}>{h}</b>)}</p>}
        {ask && <p className="sf-hint" role="status">{ask}</p>}
        <details open={more} onToggle={(e) => setMore(e.currentTarget.open)}>
          <summary>{t("Afinar: planta, puerta, precio y metros del anuncio", "Refine: floor, door, price and advertised floor area")}</summary>
          <div className="extra">
            {([["floor", t("Planta", "Floor"), "3", "text"], ["door", t("Puerta", "Door"), "1", "text"], ["price", kind === "alquiler" ? t("Renta (€/mes)", "Rent (€/month)") : t("Precio (€)", "Price (€)"), kind === "alquiler" ? "1200" : "389000", "numeric"], ["advertisedM2", t("m² del anuncio", "Advertised m²"), "75", "numeric"]] as const).map(([k, label, ph, mode]) => (
              <label key={k} className="field">{label}<input className="input" name={k} placeholder={ph} inputMode={mode} value={fields[k]} onChange={(e) => { setFields((f) => ({ ...f, [k]: e.target.value })); setHeard([]); }} /></label>
            ))}
          </div>
        </details>
      </form>

      {found && (
        <div className="card sf-verify">
          <div className="sf-found">
            {!noPhoto && (
              // eslint-disable-next-line @next/next/no-img-element -- foto del Catastro servida por /api/fachada
              <img className="sf-photo" src={`/api/fachada?parcela=${encodeURIComponent(found.parcelRef)}`} alt={t("Fachada del edificio según el Catastro", "The building's façade, from the Cadastre")} onError={() => setNoPhoto(true)} />
            )}
            <div>
              <div className="eyebrow">{t("Finca encontrada en el Catastro", "Building found in the Cadastre")}</div>
              <b className="sf-addr">{found.address ? readableAddress(found.address.replace(/\s+(Es|Pl|Pt):\S+/gi, ""), lang).line : t("Finca", "Building")}</b>
              {found.address && readableAddress(found.address, lang).place && <span className="sf-sub">{readableAddress(found.address, lang).place}</span>}
              <span className="muted sf-parcel">{t("Parcela", "Plot")} {found.parcelRef}</span>
              {!noPhoto && <span className="sf-sub muted">{t("¿Es este edificio? Foto oficial del Catastro.", "Is this the building? Official Cadastre photo.")}</span>}
            </div>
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
              <p className="sf-recap">
                <span>{t("Vas a pedir el informe de", "You're requesting the report on")}</span>
                <b>{[
                  found.candidates.find((c) => c.ref === ref) ? trUnit(found.candidates.find((c) => c.ref === ref)!.label, lang) : null,
                  kind === "compra" ? t("para comprar", "to buy") : t("para alquilar", "to rent"),
                  extra.price ? (kind === "alquiler" ? t(`${miles(+extra.price)} € al mes`, `€${miles(+extra.price, ",")} a month`) : t(`${miles(+extra.price)} €`, `€${miles(+extra.price, ",")}`)) : null,
                  extra.advertisedM2 ? t(`${extra.advertisedM2} m² en el anuncio`, `${extra.advertisedM2} m² advertised`) : null,
                ].filter(Boolean).join(" · ")}</b>
                {!extra.price && <small>{t("Sin precio no podemos decirte si es caro ni cuánto te costará. Añádelo en «Afinar».", "Without a price we can't tell you whether it's expensive or what it will cost. Add it under \"Refine\".")}</small>}
              </p>
              <label className="sf-check">
                <input type="checkbox" checked={ok} onChange={(e) => setOk(e.target.checked)} />
                <span>{t("He comprobado que es la vivienda que busco (anuncio, nota simple o ficha del Catastro).", "I have checked this is the home I'm looking for (listing, registry extract or Cadastre record).")}</span>
              </label>
              <div className="sf-actions">
                <button className="btn acc" type="button" disabled={!ok || !!busy} onClick={generate}>{busy === "report" ? t("Consultando más de 20 fuentes…", "Checking 20+ sources…") : t("Ver el informe", "See the report")}</button>
                <a className="btn ghost" href={sede} target="_blank" rel="noreferrer">{t("Ver en la Sede del Catastro", "View on the Cadastre website")}</a>
              </div>
              {busy === "report" && <GenProgress done={ready} />}
            </div>
          ) : <p className="muted" style={{ margin: 0 }}>{t("Elige la vivienda para ver su referencia catastral.", "Choose the home to see its cadastral reference.")}</p>}
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}

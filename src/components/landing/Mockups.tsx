"use client";
import { useAutoTabs } from "./Motion";

/* Maquetas del producto en HTML (sin imágenes): se adaptan al tema claro/oscuro y al móvil. */

const SOURCES = [
  ["Catastro", "Edificio de 1960 · 6 plantas"],
  ["Open Data BCN", "9 pisos turísticos con licencia"],
  ["ICAEN", "Certificado energético: letra E"],
  ["AMB", "Calificación 13a · sin afectaciones"],
  ["ICGC", "Sin riesgo geológico observado"],
  ["XVPCA", "NO₂ 25 µg/m³ · PM10 16 µg/m³"],
];

/** Informe construyéndose: las fuentes se van confirmando una a una. */
export function HeroMockup() {
  return (
    <div className="mk mk-hero">
      <div className="mk-bar"><i /><i /><i /><span>urbalens · informe de ejemplo</span></div>
      <div className="mk-body">
        <div className="mk-addr"><b>Carrer de Pau Claris, 113</b><span>la Dreta de l&apos;Eixample · 0427610DF3802G</span></div>
        <ul className="mk-feed">
          {SOURCES.map(([s, t], i) => (
            <li key={s} style={{ animationDelay: `${0.5 + i * 0.55}s` }}>
              <span className="mk-ok" aria-hidden="true">✓</span><b>{s}</b><span>{t}</span>
            </li>
          ))}
        </ul>
        <div className="mk-verdict" style={{ animationDelay: `${0.6 + SOURCES.length * 0.55}s` }}>
          <div><b className="r">2</b><span>Rojas</span></div>
          <div><b className="a">5</b><span>Ámbar</span></div>
          <div><b className="g">11</b><span>Verdes</span></div>
          <p>Informe listo: 22 fuentes oficiales consultadas.</p>
        </div>
      </div>
    </div>
  );
}

export function SearchMockup() {
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>urbalens.com</span></div>
      <div className="mk-body">
        <div className="eyebrow">Dirección o referencia catastral</div>
        <div className="mk-input">Carrer de Verdi 34, 3º 1ª<span className="mk-caret" /></div>
        <div className="mk-row"><span className="chip">Precio 390.000 €</span><span className="chip">75 m² anunciados</span></div>
        <div className="mk-btn">Ver el informe</div>
      </div>
    </div>
  );
}

export function SourcesMockup() {
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>consultando fuentes</span></div>
      <div className="mk-body">
        <ul className="mk-feed static">
          {SOURCES.concat([["SNCZI", "Inundación: sin datos estatales"], ["Incasòl", "Alquiler medio: 1.141 €/mes"]]).map(([s, t]) => (
            <li key={s}><span className="mk-ok" aria-hidden="true">✓</span><b>{s}</b><span>{t}</span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function DecideMockup() {
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>tu informe · ejemplo</span></div>
      <div className="mk-body">
        <div className="mk-verdict static"><div><b className="r">2</b><span>Rojas</span></div><div><b className="a">5</b><span>Ámbar</span></div><div><b className="g">11</b><span>Verdes</span></div></div>
        <div className="mk-line red">Este piso consta con licencia de vivienda turística.</div>
        <div className="mk-line amber">ITE obligatoria desde 2015: pide el certificado.</div>
        <div className="mk-cost"><span>Coste a 10 años</span><b>612.400 €</b><div className="mk-bars">{[38, 42, 40, 44, 46, 45, 90, 48, 50, 52].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div></div>
      </div>
    </div>
  );
}

/** Escaparate del panel para agencias, con pestañas que rotan solas. */
export function AgencyShowcase() {
  const tabs = ["Vista general", "Expediente", "Informe con tu marca"];
  const { i, pick } = useAutoTabs(tabs.length);
  return (
    <div className="mk mk-wide">
      <div className="mk-tabs" role="tablist" aria-label="Plataforma para inmobiliarias">
        {tabs.map((t, k) => <button key={t} type="button" role="tab" aria-selected={i === k} onClick={() => pick(k)}>{t}</button>)}
      </div>
      <div className="mk-app">
        <aside className="mk-side" aria-hidden="true">
          <b>Finques Gràcia</b>
          {["Vista general", "Inmuebles", "Importar del CRM", "Compartidos", "Equipo", "Marca"].map((l, k) => <span key={l} className={k === (i === 0 ? 0 : 1) ? "on" : ""}>{l}</span>)}
        </aside>
        <div className="mk-main" role="tabpanel">
          {i === 0 && (
            <div className="mk-fade" key="a">
              <div className="mk-kpis"><div className="k1"><span>Inmuebles</span><b>128</b></div><div className="k2"><span>Bloqueantes</span><b>7</b></div><div className="k3"><span>Caducan este mes</span><b>12</b></div><div className="k4"><span>Compartidos</span><b>46</b></div></div>
              <div className="mk-grid2">
                <div className="mk-card"><div className="eyebrow">Pendiente hoy</div>
                  <div className="mk-line red">Falta cédula · Verdi 34, 3º 1ª</div><div className="mk-line amber">Certificado energético caduca el 12/12 · Mallorca 401</div><div className="mk-line amber">Nota simple de hace 4 meses · Taulat 57</div></div>
                <div className="mk-card"><div className="eyebrow">Altas por mes</div><svg viewBox="0 0 200 70" className="mk-area"><path d="M0 60 C20 50 30 30 50 40 S80 10 100 20 S140 50 160 30 S190 15 200 25 L200 70 L0 70Z" /><path className="ln" d="M0 60 C20 50 30 30 50 40 S80 10 100 20 S140 50 160 30 S190 15 200 25" /></svg></div>
              </div>
            </div>
          )}
          {i === 1 && (
            <div className="mk-fade" key="b">
              <div className="mk-addr"><b>Carrer de Verdi 34, 3º 1ª</b><span>Venta · 390.000 € · Ref. A-1024</span></div>
              {[["Certificado energético", "Vigente hasta 2034", "ok"], ["Cédula de habitabilidad", "Falta", "no"], ["Nota simple", "Antigua: pide una nueva", "warn"], ["ITE", "Favorable · 2031", "ok"]].map(([d, s, c]) => (
                <div key={d} className="mk-doc"><span>{d}</span><span className={`chip ${c}`}><i />{s}</span></div>
              ))}
            </div>
          )}
          {i === 2 && (
            <div className="mk-fade mk-brand" key="c">
              <div className="mk-brandbar"><b>Finques Gràcia</b><span>93 000 00 00 · finquesgracia.cat</span></div>
              <div className="mk-note"><div className="eyebrow">Comentario de Laura</div>La comunidad aprobó la fachada en 2024 y ya está pagada.</div>
              <div className="mk-verdict static"><div><b className="r">0</b><span>Rojas</span></div><div><b className="a">3</b><span>Ámbar</span></div><div><b className="g">15</b><span>Verdes</span></div></div>
              <p className="muted" style={{ fontSize: 12, margin: 0 }}>Datos oficiales verificados: la agencia no puede editarlos.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

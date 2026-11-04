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
  const tabs = ["Vista general", "Agente de IA", "Oportunidades", "Analítica"];
  const { i, pick } = useAutoTabs(tabs.length);
  // Sección del menú lateral que se ilumina en cada pestaña (igual que en el panel).
  const on = ["Vista general", "Asistente", "Oportunidades", "Analítica"][i];
  const side: [string, string?][] = [["Vista general"], ["Analítica"], ["Asistente", "IA"], ["Inmuebles", "128"], ["Alertas", "7"], ["CRM"], ["Contactos"], ["Oportunidades"], ["Marca e integración"]];
  return (
    <div className="mk mk-wide">
      <div className="mk-tabs" role="tablist" aria-label="Plataforma para inmobiliarias">
        {tabs.map((t, k) => <button key={t} type="button" role="tab" aria-selected={i === k} onClick={() => pick(k)}>{t}</button>)}
      </div>
      <div className="mk-app">
        <aside className="mk-side" aria-hidden="true">
          <b>Finques Gràcia</b>
          {side.map(([l, badge]) => l === "CRM" ? <em key={l}>CRM</em> : <span key={l} className={l === on ? "on" : ""}>{l}{badge && <i className={badge === "7" ? "red" : badge === "IA" ? "ia" : ""}>{badge}</i>}</span>)}
        </aside>
        <div className="mk-main" role="tabpanel">
          {i === 0 && (
            <div className="mk-fade" key="a">
              <div className="mk-review"><span className="eyebrow">Agentes de IA · pendiente de revisar</span><b>2 anuncios · 1 contrato · 1 documento con datos sensibles</b></div>
              <div className="mk-kpis"><div className="k1"><span>Expedientes completos</span><b>98 <small>de 128</small></b></div><div className="k2"><span>Bloqueantes</span><b>7</b></div><div className="k3"><span>Caducan en 90 días</span><b>12</b></div><div className="k4"><span>Visitas a informes</span><b>312</b></div></div>
              <div className="mk-grid2">
                <div className="mk-card"><div className="eyebrow">Pendiente hoy</div>
                  <div className="mk-line red">Falta cédula · Verdi 34, 3º 1ª</div><div className="mk-line amber">Certificado energético caduca · Mallorca 401</div><div className="mk-line amber">Visita 17:30 · Taulat 57</div></div>
                <div className="mk-card"><div className="eyebrow">Antigüedad del pipeline</div>
                  <div className="mk-cols">{[["≤1 sem", 9], ["1–4 sem", 8], ["1–3 m", 11], ["3+ m", 3]].map(([l, v], k) => <div key={l as string} style={{ ["--h" as string]: `${(v as number) * 8}%`, ["--i" as string]: k }}><i /><span>{l}</span></div>)}</div>
                </div>
              </div>
            </div>
          )}
          {i === 1 && (
            <div className="mk-fade mk-chat" key="b">
              <div className="mk-bub u">Hola, soy Julie Pineda (600 111 222). Busco un loft en Poblenou hasta 1.600 €/mes, con terraza si puede ser.</div>
              <div className="mk-tool"><i />Buscando en los contactos · no existe todavía</div>
              <div className="mk-bub b">He preparado el registro de la solicitud. Encaja con <u>Carrer del Taulat 57</u>. Revísalo y confírmalo:</div>
              <div className="mk-prop">
                <div className="mk-prop-h"><b>Registrar solicitud</b><span className="chip warn"><i />Pendiente de confirmar</span></div>
                <div className="mk-prop-f"><span>Contacto<b>Julie Pineda · 600 111 222</b></span><span>Oportunidad<b>Alquilar · 1.600 € · Poblenou</b></span><span>Nota<b>WhatsApp: loft con terraza</b></span></div>
                <div className="mk-prop-a"><span className="mk-btn">Confirmar</span><span className="mk-btn ghost">Descartar</span></div>
              </div>
            </div>
          )}
          {i === 2 && (
            <div className="mk-fade mk-board" key="c">
              {[["Nuevo", [["Julie Pineda", "Alquilar · 1.600 €"], ["Borja Soler", "Captación · 350.000 €"]]], ["Contacto", [["Marta Vidal", "Comprar · 420.000 €"], ["Jordi Mas", "Alquilar · 1.200 €"]]], ["Visita", [["Pau Ferrer", "Comprar · Taulat 57"]]], ["Oferta", [["Anna Roca", "Comprar · 390.000 €"]]]].map(([col, cards], k) => (
                <div key={col as string} className="mk-col"><header><b>{col as string}</b><i>{(cards as string[][]).length}</i></header>
                  {(cards as string[][]).map(([n, d]) => <div key={n} className={`mk-lead${k === 2 ? " drag" : ""}`}><b>{n}</b><span>{d}</span></div>)}
                </div>
              ))}
            </div>
          )}
          {i === 3 && (
            <div className="mk-fade" key="d">
              <div className="mk-kpis"><div className="k1"><span>Oportunidades</span><b>42</b></div><div className="k4"><span>Tasa de cierre</span><b>32 %</b></div><div className="k3"><span>Altas en cartera</span><b>18</b></div><div className="k1"><span>Ahorro IA</span><b>≈46 h</b></div></div>
              <div className="mk-grid2">
                <div className="mk-card"><div className="eyebrow">Embudo</div>
                  {[["Nuevo", 100], ["Contactado", 70], ["Visita", 38], ["Oferta", 18], ["Ganado", 12]].map(([l, v], k) => <div key={l as string} className="mk-fun" style={{ ["--w" as string]: `${v}%`, ["--i" as string]: k }}><span>{l}</span><i /></div>)}
                </div>
                <div className="mk-card"><div className="eyebrow">Nuevos clientes por mes</div>
                  <div className="mk-cols stack">{[3, 5, 4, 7, 6, 9].map((v, k) => <div key={k} style={{ ["--h" as string]: `${v * 10}%`, ["--i" as string]: k }}><i /><span>{["Jun", "Jul", "Ago", "Sep", "Oct", "Nov"][k]}</span></div>)}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

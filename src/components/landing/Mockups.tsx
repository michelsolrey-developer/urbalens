"use client";
import { useAutoTabs } from "./Motion";
import { useT } from "@/i18n/client";
import type { T } from "@/i18n/core";

/* Maquetas del producto en HTML (sin imágenes): se adaptan al tema claro/oscuro y al móvil. */

const sources = (t: T) => [
  [t("Catastro", "Cadastre"), t("Edificio de 1960 · 6 plantas", "1960 building · 6 storeys")],
  ["Open Data BCN", t("9 pisos turísticos con licencia", "9 licensed tourist flats")],
  ["ICAEN", t("Certificado energético: letra E", "Energy certificate: rating E")],
  ["AMB", t("Calificación 13a · sin afectaciones", "Zoning 13a · no restrictions")],
  ["ICGC", t("Sin riesgo geológico observado", "No geological risk observed")],
  ["XVPCA", "NO₂ 25 µg/m³ · PM10 16 µg/m³"],
];

/** Informe construyéndose: las fuentes se van confirmando una a una. */
export function HeroMockup() {
  const t = useT();
  const SOURCES = sources(t);
  return (
    <div className="mk mk-hero">
      <div className="mk-bar"><i /><i /><i /><span>urbalens · {t("informe de ejemplo", "sample report")}</span></div>
      <div className="mk-body">
        <div className="mk-addr"><b>Carrer de Pau Claris, 113</b><span>la Dreta de l&apos;Eixample · 0427610DF3802G</span></div>
        <ul className="mk-feed">
          {SOURCES.map(([s, x], i) => (
            <li key={s} style={{ animationDelay: `${0.5 + i * 0.55}s` }}>
              <span className="mk-ok" aria-hidden="true">✓</span><b>{s}</b><span>{x}</span>
            </li>
          ))}
        </ul>
        <div className="mk-verdict" style={{ animationDelay: `${0.6 + SOURCES.length * 0.55}s` }}>
          <div><b className="r">2</b><span>{t("Rojas", "Red")}</span></div>
          <div><b className="a">5</b><span>{t("Ámbar", "Amber")}</span></div>
          <div><b className="g">11</b><span>{t("Verdes", "Green")}</span></div>
          <p>{t("Informe listo: 22 fuentes oficiales consultadas.", "Report ready: 22 official sources checked.")}</p>
        </div>
      </div>
    </div>
  );
}

export function SearchMockup() {
  const t = useT();
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>urbalens.com</span></div>
      <div className="mk-body">
        <div className="eyebrow">{t("Dirección o referencia catastral", "Address or cadastral reference")}</div>
        <div className="mk-input">Carrer de Verdi 34, 3º 1ª<span className="mk-caret" /></div>
        <div className="mk-row"><span className="chip">{t("Precio 390.000 €", "Price €390,000")}</span><span className="chip">{t("75 m² anunciados", "75 m² advertised")}</span></div>
        <div className="mk-btn">{t("Ver el informe", "See the report")}</div>
      </div>
    </div>
  );
}

export function SourcesMockup() {
  const t = useT();
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>{t("consultando fuentes", "checking sources")}</span></div>
      <div className="mk-body">
        <ul className="mk-feed static">
          {sources(t).concat([["SNCZI", t("Inundación: sin datos estatales", "Flooding: no national data")], ["Incasòl", t("Alquiler medio: 1.141 €/mes", "Average rent: €1,141/month")]]).map(([s, x]) => (
            <li key={s}><span className="mk-ok" aria-hidden="true">✓</span><b>{s}</b><span>{x}</span></li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function DecideMockup() {
  const t = useT();
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>{t("tu informe · ejemplo", "your report · sample")}</span></div>
      <div className="mk-body">
        <div className="mk-verdict static"><div><b className="r">2</b><span>{t("Rojas", "Red")}</span></div><div><b className="a">5</b><span>{t("Ámbar", "Amber")}</span></div><div><b className="g">11</b><span>{t("Verdes", "Green")}</span></div></div>
        <div className="mk-line red">{t("Este piso consta con licencia de vivienda turística.", "This flat is registered as a tourist rental.")}</div>
        <div className="mk-line amber">{t("ITE obligatoria desde 2015: pide el certificado.", "Building inspection required since 2015: ask for the certificate.")}</div>
        <div className="mk-cost"><span>{t("Coste a 10 años", "10-year cost")}</span><b>{t("612.400 €", "€612,400")}</b><div className="mk-bars">{[38, 42, 40, 44, 46, 45, 90, 48, 50, 52].map((h, i) => <i key={i} style={{ height: `${h}%` }} />)}</div></div>
      </div>
    </div>
  );
}

/** Escaparate del panel para agencias, con pestañas que rotan solas. */
export function AgencyShowcase() {
  const t = useT();
  const tabs = [t("Vista general", "Overview"), t("Agente de IA", "AI agent"), t("Oportunidades", "Opportunities"), t("Analítica", "Analytics")];
  const { i, pick } = useAutoTabs(tabs.length);
  // Sección del menú lateral que se ilumina en cada pestaña (igual que en el panel).
  const on = ["overview", "assistant", "leads", "analytics"][i];
  const side: [string, string, string?][] = [["overview", t("Vista general", "Overview")], ["analytics", t("Analítica", "Analytics")], ["assistant", t("Asistente", "Assistant"), t("IA", "AI")], ["assets", t("Inmuebles", "Properties"), "128"], ["alerts", t("Alertas", "Alerts"), "7"], ["crm", "CRM"], ["contacts", t("Contactos", "Contacts")], ["leads", t("Oportunidades", "Opportunities")], ["brand", t("Marca e integración", "Brand and integration")]];
  const board: [string, [string, string][]][] = [
    [t("Nuevo", "New"), [["Julie Pineda", t("Alquilar · 1.600 €", "Rent · €1,600")], ["Borja Soler", t("Captación · 350.000 €", "Listing · €350,000")]]],
    [t("Contacto", "Contacted"), [["Marta Vidal", t("Comprar · 420.000 €", "Buy · €420,000")], ["Jordi Mas", t("Alquilar · 1.200 €", "Rent · €1,200")]]],
    [t("Visita", "Viewing"), [["Pau Ferrer", t("Comprar · Taulat 57", "Buy · Taulat 57")]]],
    [t("Oferta", "Offer"), [["Anna Roca", t("Comprar · 390.000 €", "Buy · €390,000")]]],
  ];
  return (
    <div className="mk mk-wide">
      <div className="mk-tabs" role="tablist" aria-label={t("Plataforma para inmobiliarias", "Platform for real estate agencies")}>
        {tabs.map((x, k) => <button key={x} type="button" role="tab" aria-selected={i === k} onClick={() => pick(k)}>{x}</button>)}
      </div>
      <p className="sr-only">{t("Ejemplo del panel de una agencia: alertas de la cartera, agentes trabajando, oportunidades y analítica.", "Example of an agency panel: portfolio alerts, agents at work, opportunities and analytics.")}</p>
      <div className="mk-app" aria-hidden="true">
        <aside className="mk-side">
          <b>Finques Gràcia</b>
          {side.map(([k, l, badge]) => k === "crm" ? <em key={k}>CRM</em> : <span key={k} className={k === on ? "on" : ""}>{l}{badge && <i className={k === "alerts" ? "red" : k === "assistant" ? "ia" : ""}>{badge}</i>}</span>)}
        </aside>
        <div className="mk-main" role="tabpanel">
          {i === 0 && (
            <div className="mk-fade" key="a">
              <div className="mk-review"><span className="eyebrow">{t("Agentes de IA · pendiente de revisar", "AI agents · awaiting review")}</span><b>{t("2 anuncios · 1 contrato · 1 documento con datos sensibles", "2 listings · 1 contract · 1 document with sensitive data")}</b></div>
              <div className="mk-kpis"><div className="k1"><span>{t("Expedientes completos", "Complete files")}</span><b>98 <small>{t("de 128", "of 128")}</small></b></div><div className="k2"><span>{t("Bloqueantes", "Blocking")}</span><b>7</b></div><div className="k3"><span>{t("Caducan en 90 días", "Expire within 90 days")}</span><b>12</b></div><div className="k4"><span>{t("Visitas a informes", "Report views")}</span><b>312</b></div></div>
              <div className="mk-grid2">
                <div className="mk-card"><div className="eyebrow">{t("Lo urgente de tu cartera", "Urgent in your portfolio")}</div>
                  <div className="mk-line red">{t("Falta cédula · Verdi 34, 3º 1ª", "Habitability certificate missing · Verdi 34, 3º 1ª")}</div><div className="mk-line amber">{t("Certificado energético caduca · Mallorca 401", "Energy certificate expires · Mallorca 401")}</div><div className="mk-line amber">{t("Visita 17:30 · Taulat 57", "Viewing 17:30 · Taulat 57")}</div></div>
                <div className="mk-card"><div className="eyebrow">{t("Antigüedad del pipeline", "Pipeline ageing")}</div>
                  <div className="mk-cols">{[[t("≤1 sem", "≤1 wk"), 9], [t("1–4 sem", "1–4 wk"), 8], [t("1–3 m", "1–3 mo"), 11], [t("3+ m", "3+ mo"), 3]].map(([l, v], k) => <div key={l as string} style={{ ["--h" as string]: `${(v as number) * 8}%`, ["--i" as string]: k }}><i /><span>{l}</span></div>)}</div>
                </div>
              </div>
            </div>
          )}
          {i === 1 && (
            <div className="mk-fade mk-chat" key="b">
              <div className="mk-bub u">{t("Hola, soy Julie Pineda (600 111 222). Busco un loft en Poblenou hasta 1.600 €/mes, con terraza si puede ser.", "Hi, I'm Julie Pineda (600 111 222). I'm looking for a loft in Poblenou up to €1,600/month, ideally with a terrace.")}</div>
              <div className="mk-tool"><i />{t("Buscando en los contactos · no existe todavía", "Searching contacts · not on file yet")}</div>
              <div className="mk-bub b">{t("He preparado el registro de la solicitud. Encaja con", "I've prepared the enquiry record. It matches")} <u>Carrer del Taulat 57</u>. {t("Revísalo y confírmalo:", "Review and confirm it:")}</div>
              <div className="mk-prop">
                <div className="mk-prop-h"><b>{t("Registrar solicitud", "Log enquiry")}</b><span className="chip warn"><i />{t("Pendiente de confirmar", "Awaiting confirmation")}</span></div>
                <div className="mk-prop-f"><span>{t("Contacto", "Contact")}<b>Julie Pineda · 600 111 222</b></span><span>{t("Oportunidad", "Opportunity")}<b>{t("Alquilar · 1.600 € · Poblenou", "Rent · €1,600 · Poblenou")}</b></span><span>{t("Nota", "Note")}<b>{t("WhatsApp: loft con terraza", "WhatsApp: loft with terrace")}</b></span></div>
                <div className="mk-prop-a"><span className="mk-btn">{t("Confirmar", "Confirm")}</span><span className="mk-btn ghost">{t("Descartar", "Discard")}</span></div>
              </div>
            </div>
          )}
          {i === 2 && (
            <div className="mk-fade mk-board" key="c">
              {board.map(([col, cards], k) => (
                <div key={col} className="mk-col"><header><b>{col}</b><i>{cards.length}</i></header>
                  {cards.map(([n, d]) => <div key={n} className={`mk-lead${k === 2 ? " drag" : ""}`}><b>{n}</b><span>{d}</span></div>)}
                </div>
              ))}
            </div>
          )}
          {i === 3 && (
            <div className="mk-fade" key="d">
              <div className="mk-kpis"><div className="k1"><span>{t("Oportunidades", "Opportunities")}</span><b>42</b></div><div className="k4"><span>{t("Tasa de cierre", "Win rate")}</span><b>32 %</b></div><div className="k3"><span>{t("Altas en cartera", "New listings")}</span><b>18</b></div><div className="k1"><span>{t("Ahorro IA", "AI time saved")}</span><b>≈46 h</b></div></div>
              <div className="mk-grid2">
                <div className="mk-card"><div className="eyebrow">{t("Embudo", "Funnel")}</div>
                  {[[t("Nuevo", "New"), 100], [t("Contactado", "Contacted"), 70], [t("Visita", "Viewing"), 38], [t("Oferta", "Offer"), 18], [t("Ganado", "Won"), 12]].map(([l, v], k) => <div key={l as string} className="mk-fun" style={{ ["--w" as string]: `${v}%`, ["--i" as string]: k }}><span>{l}</span><i /></div>)}
                </div>
                <div className="mk-card"><div className="eyebrow">{t("Nuevos clientes por mes", "New clients per month")}</div>
                  <div className="mk-cols stack">{[3, 5, 4, 7, 6, 9].map((v, k) => <div key={k} style={{ ["--h" as string]: `${v * 10}%`, ["--i" as string]: k }}><i /><span>{(t("Jun,Jul,Ago,Sep,Oct,Nov", "Jun,Jul,Aug,Sep,Oct,Nov")).split(",")[k]}</span></div>)}</div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

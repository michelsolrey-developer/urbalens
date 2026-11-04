"use client";
import { useEffect, useRef, useState } from "react";
import { useT } from "@/i18n/client";

/* Maquetas de los agentes de IA para la página de agencias. HTML puro: se adaptan al tema y al móvil. */

/** Consola del héroe: los agentes van completando tareas sobre un inmueble. */
export function AgentConsole() {
  const t = useT();
  const RUN = [
    [t("Captación", "Sourcing"), t("Catastro: 1960 · 6 plantas · 78 m² construidos", "Cadastre: 1960 · 6 storeys · 78 m² built"), "ok"],
    [t("Captación", "Sourcing"), t("ICAEN: certificado energético E, vigente hasta 2034", "ICAEN: energy certificate E, valid until 2034"), "ok"],
    [t("Documentos", "Documents"), t("Nota simple leída: sin cargas · titular verificado", "Land registry extract read: no charges · owner verified"), "ok"],
    [t("Documentos", "Documents"), t("Falta la cédula de habitabilidad", "Habitability certificate missing"), "warn"],
    [t("Anuncio", "Listing"), t("Descripción en castellano, catalán e inglés", "Description in Spanish, Catalan and English"), "ok"],
    [t("Portales", "Portals"), t("Ficha preparada para Idealista y Fotocasa", "Listing ready for Idealista and Fotocasa"), "ok"],
    [t("Seguimiento", "Follow-up"), t("Aviso: el certificado de deudas caduca en 30 días", "Alert: the service charge certificate expires in 30 days"), "warn"],
  ] as const;
  return (
    <div className="mk ag-console">
      <div className="mk-bar"><i /><i /><i /><span>{t("agentes", "agents")} · Verdi 34, 3º 1ª</span></div>
      <div className="mk-body">
        <div className="ag-console-head">
          <div className="mk-addr"><b>Carrer de Verdi 34, 3º 1ª</b><span>{t("Venta · 390.000 €", "For sale · €390,000")} · Ref. A-1024</span></div>
          <span className="ag-live"><i />{t("5 agentes trabajando", "5 agents at work")}</span>
        </div>
        <ul className="ag-log">
          {RUN.map(([a, x, s], i) => (
            <li key={x} style={{ animationDelay: `${0.4 + i * 0.6}s` }}>
              <span className={`ag-dot ${s}`} aria-hidden="true">{s === "ok" ? "✓" : "!"}</span>
              <b>{a}</b><span>{x}</span>
            </li>
          ))}
        </ul>
        <div className="ag-console-foot" style={{ animationDelay: `${0.6 + RUN.length * 0.6}s` }}>
          <span>{t("Expediente al 92 %", "File 92% complete")}</span><div className="ag-meter"><i /></div><span className="chip ok"><i />{t("Listo para revisar", "Ready to review")}</span>
        </div>
      </div>
    </div>
  );
}

/** Texto que se escribe solo al entrar en pantalla. */
function Typing({ text, speed = 18 }: { text: string; speed?: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [n, setN] = useState(text.length);
  useEffect(() => {
    const el = ref.current;
    if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    setN(0);
    let t: ReturnType<typeof setInterval> | undefined;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      t = setInterval(() => setN((x) => { if (x >= text.length) { clearInterval(t); return x; } return x + 2; }), speed);
    }, { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); if (t) clearInterval(t); };
  }, [text, speed]);
  return <p ref={ref} className="ag-type">{text.slice(0, n)}{n < text.length && <span className="mk-caret" />}</p>;
}

export function CollectMockup() {
  const t = useT();
  const rows = [
    [t("Catastro", "Cadastre"), t("Superficie, año, plantas y uso", "Floor area, year, storeys and use")], [t("Registro", "Land Registry"), t("Nota simple: cargas y titularidad", "Extract: charges and ownership")], ["ICAEN", t("Certificado energético del piso", "The flat's energy certificate")],
    ["Open Data BCN", t("Pisos turísticos y locales del edificio", "Tourist flats and shops in the building")], ["AMB", t("Calificación urbanística", "Zoning")], [t("Tu CRM", "Your CRM"), t("Precio, fotos y propietario", "Price, photos and owner")],
  ];
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>{t("agente de captación", "sourcing agent")}</span></div>
      <div className="mk-body">
        <div className="eyebrow">{t("Recopilando el inmueble", "Assembling the property")}</div>
        <ul className="mk-feed static ag-collect">
          {rows.map(([s, x], i) => <li key={s} style={{ "--i": i } as React.CSSProperties}><span className="mk-ok" aria-hidden="true">✓</span><b>{s}</b><span>{x}</span></li>)}
        </ul>
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>{t("Cada dato guarda su fuente y la fecha en que se consultó.", "Every figure keeps its source and the date it was checked.")}</p>
      </div>
    </div>
  );
}

export function ListingMockup() {
  const t = useT();
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>{t("agente de anuncios", "listings agent")}</span></div>
      <div className="mk-body">
        <div className="ag-langs"><span className={t("on", "")}>Castellano</span><span>Català</span><span className={t("", "on")}>English</span></div>
        <div className="ag-title">{t("Exterior luminoso en el corazón de Gràcia, 3 hab.", "Bright, street-facing 3-bed in the heart of Gràcia")}</div>
        <Typing text={t("Piso exterior de 72 m² útiles en una finca de 1960 con ascensor, a dos calles de la plaza del Sol. Tres habitaciones, cocina independiente y balcón a la calle Verdi. Certificado energético E. Finca con ITE favorable hasta 2031 y sin pisos turísticos en la escalera.", "Street-facing flat with 72 m² of usable space in a 1960 building with a lift, two streets from Plaça del Sol. Three bedrooms, separate kitchen and a balcony over Carrer de Verdi. Energy certificate E. The building has a favourable inspection until 2031 and no tourist flats on the staircase.")} />
        <div className="mk-row"><span className="chip ok"><i />{t("Datos verificados con Catastro", "Data checked against the Cadastre")}</span><span className="chip">{t("12 fotos ordenadas", "12 photos sorted")}</span></div>
      </div>
    </div>
  );
}

export function PublishMockup() {
  const t = useT();
  const portals = [["Idealista", true], ["Fotocasa", true], ["Habitaclia", true], ["pisos.com", false]] as const;
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>{t("agente de publicación", "publishing agent")}</span></div>
      <div className="mk-body">
        <div className="eyebrow">{t("Una ficha, todos los portales", "One listing, every portal")}</div>
        {portals.map(([p, s], i) => (
          <div key={p} className="ag-portal" style={{ "--i": i } as React.CSSProperties}>
            <b>{p}</b><div className="ag-prog"><i /></div><span className={`chip ${s ? "ok" : ""}`}><i />{s ? t("Preparado", "Ready") : t("En cola", "Queued")}</span>
          </div>
        ))}
        <div className="mk-line">{t("Precio, fotos y descripción iguales en todos. Si cambias el precio en el CRM, se actualiza en cada portal.", "Same price, photos and description everywhere. Change the price in the CRM and it updates on every portal.")}</div>
      </div>
    </div>
  );
}

export function FollowMockup() {
  const t = useT();
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>{t("agente de seguimiento", "follow-up agent")}</span></div>
      <div className="mk-body">
        <div className="eyebrow">{t("Esta semana", "This week")}</div>
        <div className="ag-timeline">
          <div className="red"><b>{t("Hoy", "Today")}</b><span>{t("Falta cédula · Verdi 34. Bloquea la firma: pídela al propietario.", "Habitability certificate missing · Verdi 34. It blocks the signing: ask the owner for it.")}</span></div>
          <div className="amber"><b>{t("Jueves", "Thursday")}</b><span>{t("Nota simple con 85 días · Taulat 57. Conviene pedir una nueva.", "Land registry extract is 85 days old · Taulat 57. Better order a new one.")}</span></div>
          <div><b>{t("Viernes", "Friday")}</b><span>{t("El informe de Mallorca 401 se ha abierto 6 veces.", "The Mallorca 401 report has been opened 6 times.")}</span></div>
          <div className="amber"><b>12/12</b><span>{t("Certificado energético caduca · Mallorca 401.", "Energy certificate expires · Mallorca 401.")}</span></div>
        </div>
      </div>
    </div>
  );
}

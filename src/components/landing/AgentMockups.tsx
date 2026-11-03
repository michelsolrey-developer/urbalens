"use client";
import { useEffect, useRef, useState } from "react";

/* Maquetas de los agentes de IA para la página de agencias. HTML puro: se adaptan al tema y al móvil. */

const RUN = [
  ["Captación", "Catastro: 1960 · 6 plantas · 78 m² construidos", "ok"],
  ["Captación", "ICAEN: certificado energético E, vigente hasta 2034", "ok"],
  ["Documentos", "Nota simple leída: sin cargas · titular verificado", "ok"],
  ["Documentos", "Falta la cédula de habitabilidad", "warn"],
  ["Anuncio", "Descripción en castellano, catalán e inglés", "ok"],
  ["Portales", "Ficha preparada para Idealista y Fotocasa", "ok"],
  ["Seguimiento", "Aviso: el certificado de deudas caduca en 30 días", "warn"],
] as const;

/** Consola del héroe: los agentes van completando tareas sobre un inmueble. */
export function AgentConsole() {
  return (
    <div className="mk ag-console">
      <div className="mk-bar"><i /><i /><i /><span>agentes · Verdi 34, 3º 1ª</span></div>
      <div className="mk-body">
        <div className="ag-console-head">
          <div className="mk-addr"><b>Carrer de Verdi 34, 3º 1ª</b><span>Venta · 390.000 € · Ref. A-1024</span></div>
          <span className="ag-live"><i />5 agentes trabajando</span>
        </div>
        <ul className="ag-log">
          {RUN.map(([a, t, s], i) => (
            <li key={t} style={{ animationDelay: `${0.4 + i * 0.6}s` }}>
              <span className={`ag-dot ${s}`} aria-hidden="true">{s === "ok" ? "✓" : "!"}</span>
              <b>{a}</b><span>{t}</span>
            </li>
          ))}
        </ul>
        <div className="ag-console-foot" style={{ animationDelay: `${0.6 + RUN.length * 0.6}s` }}>
          <span>Expediente al 92 %</span><div className="ag-meter"><i /></div><span className="chip ok"><i />Listo para revisar</span>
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
  const rows = [
    ["Catastro", "Superficie, año, plantas y uso"], ["Registro", "Nota simple: cargas y titularidad"], ["ICAEN", "Certificado energético del piso"],
    ["Open Data BCN", "Pisos turísticos y locales del edificio"], ["AMB", "Calificación urbanística"], ["Tu CRM", "Precio, fotos y propietario"],
  ];
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>agente de captación</span></div>
      <div className="mk-body">
        <div className="eyebrow">Recopilando el inmueble</div>
        <ul className="mk-feed static ag-collect">
          {rows.map(([s, t], i) => <li key={s} style={{ "--i": i } as React.CSSProperties}><span className="mk-ok" aria-hidden="true">✓</span><b>{s}</b><span>{t}</span></li>)}
        </ul>
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Cada dato guarda su fuente y la fecha en que se consultó.</p>
      </div>
    </div>
  );
}

export function ListingMockup() {
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>agente de anuncios</span></div>
      <div className="mk-body">
        <div className="ag-langs"><span className="on">Castellano</span><span>Català</span><span>English</span></div>
        <div className="ag-title">Exterior luminoso en el corazón de Gràcia, 3 hab.</div>
        <Typing text="Piso exterior de 72 m² útiles en una finca de 1960 con ascensor, a dos calles de la plaza del Sol. Tres habitaciones, cocina independiente y balcón a la calle Verdi. Certificado energético E. Finca con ITE favorable hasta 2031 y sin pisos turísticos en la escalera." />
        <div className="mk-row"><span className="chip ok"><i />Datos verificados con Catastro</span><span className="chip">12 fotos ordenadas</span></div>
      </div>
    </div>
  );
}

export function PublishMockup() {
  const portals = [["Idealista", "Preparado"], ["Fotocasa", "Preparado"], ["Habitaclia", "Preparado"], ["pisos.com", "En cola"]];
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>agente de publicación</span></div>
      <div className="mk-body">
        <div className="eyebrow">Una ficha, todos los portales</div>
        {portals.map(([p, s], i) => (
          <div key={p} className="ag-portal" style={{ "--i": i } as React.CSSProperties}>
            <b>{p}</b><div className="ag-prog"><i /></div><span className={`chip ${s === "Preparado" ? "ok" : ""}`}><i />{s}</span>
          </div>
        ))}
        <div className="mk-line">Precio, fotos y descripción iguales en todos. Si cambias el precio en el CRM, se actualiza en cada portal.</div>
      </div>
    </div>
  );
}

export function FollowMockup() {
  return (
    <div className="mk">
      <div className="mk-bar"><i /><i /><i /><span>agente de seguimiento</span></div>
      <div className="mk-body">
        <div className="eyebrow">Esta semana</div>
        <div className="ag-timeline">
          <div className="red"><b>Hoy</b><span>Falta cédula · Verdi 34. Bloquea la firma: pídela al propietario.</span></div>
          <div className="amber"><b>Jueves</b><span>Nota simple con 85 días · Taulat 57. Conviene pedir una nueva.</span></div>
          <div><b>Viernes</b><span>El informe de Mallorca 401 se ha abierto 6 veces.</span></div>
          <div className="amber"><b>12/12</b><span>Certificado energético caduca · Mallorca 401.</span></div>
        </div>
      </div>
    </div>
  );
}

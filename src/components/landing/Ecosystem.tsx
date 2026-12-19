"use client";
import Link from "@/i18n/Link";
import { useT } from "@/i18n/client";

/*
 * El ecosistema de agentes: una tarjeta por momento del trabajo, con una ilustración de línea que se
 * dibuja al entrar en pantalla (data-reveal). Sin número de agentes ni estados.
 * Clases del SVG: d = trazo que se dibuja; f = línea punteada que fluye; p = punto que late;
 * a = color de acento. Con movimiento reducido se ve el estado final.
 */

const S = { fill: "none", stroke: "currentColor", strokeWidth: 1.3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const D = { pathLength: 1, className: "d" } as const;

const ART: Record<string, React.ReactNode> = {
  captar: (
    <g {...S}>
      <path {...D} d="M30 44h70a10 10 0 0 1 10 10v26a10 10 0 0 1-10 10H58l-14 12v-12H30a10 10 0 0 1-10-10V54a10 10 0 0 1 10-10z" />
      {[34, 42, 50, 58, 66, 74, 82, 90].map((x, i) => <line key={x} className="w" style={{ "--i": i } as React.CSSProperties} x1={x} x2={x} y1={67 - [4, 9, 14, 7, 12, 5, 10, 3][i]} y2={67 + [4, 9, 14, 7, 12, 5, 10, 3][i]} />)}
      <path className="f" d="M112 67c14 0 16-30 34-30" strokeDasharray="1.5 4" />
      <path className="f" d="M112 67c14 0 16 30 34 30" strokeDasharray="1.5 4" />
      <rect {...D} x="148" y="22" width="74" height="32" rx="7" />
      <circle {...D} cx="162" cy="38" r="6" /><line {...D} x1="174" x2="208" y1="34" y2="34" /><line {...D} x1="174" x2="196" y1="43" y2="43" />
      <rect {...D} x="148" y="82" width="74" height="32" rx="7" />
      <path {...D} d="M156 104l7-7 7 7M158 102v6h10v-6" /><line {...D} x1="178" x2="210" y1="94" y2="94" /><line {...D} x1="178" x2="200" y1="103" y2="103" />
      <circle className="p a" cx="146" cy="37" r="2.6" fill="currentColor" stroke="none" />
    </g>
  ),
  documentar: (
    <g {...S}>
      <path {...D} d="M62 18h56l18 18v104H62z" /><path {...D} d="M118 18v18h18" />
      <line {...D} x1="76" x2="122" y1="50" y2="50" /><line {...D} x1="76" x2="112" y1="62" y2="62" />
      <rect className="f" x="71" y="69" width="56" height="14" rx="4" strokeDasharray="1.5 3.5" /><line {...D} x1="76" x2="118" y1="76" y2="76" />
      <line {...D} x1="76" x2="104" y1="96" y2="96" /><line {...D} x1="76" x2="116" y1="108" y2="108" />
      <circle {...D} cx="160" cy="104" r="24" /><line {...D} x1="177" x2="192" y1="121" y2="136" />
      <path className="d a" pathLength={1} d="M149 104l8 8 15-16" />
      <circle className="p a" cx="127" cy="76" r="2.6" fill="currentColor" stroke="none" />
    </g>
  ),
  tramitar: (
    <g {...S}>
      <path {...D} d="M22 58l40-22 40 22z" /><line {...D} x1="26" x2="98" y1="62" y2="62" />
      {[34, 50, 66, 82].map((x) => <line key={x} {...D} x1={x} x2={x} y1="68" y2="108" />)}
      <line {...D} x1="22" x2="102" y1="114" y2="114" />
      <path className="f" d="M108 86h30" strokeDasharray="1.5 4" />
      <path {...D} d="M146 30h56l14 14v92h-70z" /><line {...D} x1="158" x2="200" y1="58" y2="58" /><line {...D} x1="158" x2="190" y1="70" y2="70" />
      <circle className="d a" pathLength={1} cx="196" cy="110" r="16" /><circle className="f a" cx="196" cy="110" r="11" strokeDasharray="1.5 3" />
      <circle className="p a" cx="140" cy="86" r="2.6" fill="currentColor" stroke="none" />
    </g>
  ),
  visitar: (
    <g {...S}>
      <path {...D} d="M80 30h-14a8 8 0 0 0-8 8v14M160 30h14a8 8 0 0 1 8 8v14M80 130h-14a8 8 0 0 1-8-8v-14M160 130h14a8 8 0 0 0 8-8v-14" />
      <path {...D} d="M90 76l30-24 30 24" /><path {...D} d="M96 72v34h48V72" /><rect {...D} x="113" y="88" width="14" height="18" rx="1.5" />
      <circle className="p a" cx="170" cy="40" r="3" fill="currentColor" stroke="none" />
      {[0, 1, 2].map((i) => <rect key={i} className="d t" pathLength={1} style={{ "--i": i } as React.CSSProperties} x={84 + i * 26} y="140" width="20" height="14" rx="3" />)}
    </g>
  ),
  anunciar: (
    <g {...S}>
      <rect {...D} x="24" y="22" width="112" height="118" rx="10" />
      <rect {...D} x="34" y="32" width="92" height="52" rx="5" /><path {...D} d="M40 78l22-20 16 14 12-9 30 15" /><circle {...D} cx="108" cy="46" r="5" />
      <line {...D} x1="34" x2="110" y1="98" y2="98" /><line {...D} x1="34" x2="94" y1="110" y2="110" /><line {...D} x1="34" x2="70" y1="124" y2="124" />
      {["ES", "CA", "EN"].map((l, i) => (
        <g key={l}>
          <path className="f" d={`M138 ${80} C152 80 150 ${44 + i * 36} 166 ${44 + i * 36}`} strokeDasharray="1.5 4" />
          <rect {...D} x="168" y={32 + i * 36} width="48" height="24" rx="12" />
          <text x="192" y={48 + i * 36} textAnchor="middle" fontSize="10" fontFamily="var(--f-mono)" fill="currentColor" stroke="none" className="tx">{l}</text>
        </g>
      ))}
      <circle className="p a" cx="138" cy="80" r="2.6" fill="currentColor" stroke="none" />
    </g>
  ),
  atender: (
    <g {...S}>
      <path {...D} d="M30 28h96a8 8 0 0 1 8 8v30a8 8 0 0 1-8 8H52l-12 10V74h-10a8 8 0 0 1-8-8V36a8 8 0 0 1 8-8z" />
      <line {...D} x1="36" x2="118" y1="44" y2="44" /><line {...D} x1="36" x2="96" y1="57" y2="57" />
      <path {...D} d="M210 84h-96a8 8 0 0 0-8 8v30a8 8 0 0 0 8 8h74l12 10v-10h10a8 8 0 0 0 8-8V92a8 8 0 0 0-8-8z" />
      {[0, 1, 2].map((i) => <circle key={i} className="tp a" style={{ "--i": i } as React.CSSProperties} cx={146 + i * 14} cy="107" r="3.2" fill="currentColor" stroke="none" />)}
    </g>
  ),
  cerrar: (
    <g {...S}>
      <path {...D} d="M56 16h64l18 18v110H56z" /><path {...D} d="M120 16v18h18" />
      <line {...D} x1="70" x2="124" y1="50" y2="50" /><line {...D} x1="70" x2="124" y1="62" y2="62" /><line {...D} x1="70" x2="108" y1="74" y2="74" />
      <path {...D} d="M70 118c6-14 10-14 12 0s8 12 12-2 8-10 12 4" /><line className="f" x1="70" x2="122" y1="128" y2="128" strokeDasharray="1.5 3.5" />
      <circle {...D} cx="160" cy="112" r="26" /><circle className="f" cx="160" cy="112" r="19" strokeDasharray="1.5 3.5" />
      <path className="d a" pathLength={1} d="M150 112l8 8 14-16" />
    </g>
  ),
  vigilar: (
    <g {...S}>
      <line className="f" x1="70" x2="70" y1="14" y2="150" strokeDasharray="1.5 4" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <circle {...D} cx="70" cy={34 + i * 32} r="6" />
          <line {...D} x1="76" x2="86" y1={34 + i * 32} y2={34 + i * 32} />
          <rect {...D} x="86" y={22 + i * 32} width="96" height="24" rx="6" />
          <line {...D} x1="96" x2={140 - (i % 2) * 18} y1={34 + i * 32} y2={34 + i * 32} />
          <line className="f" x1={150} x2={172} y1={34 + i * 32} y2={34 + i * 32} strokeDasharray="1 3" />
        </g>
      ))}
      <circle className="p a" cx="70" cy="130" r="3" fill="currentColor" stroke="none" />
    </g>
  ),
};

export function Ecosystem() {
  const t = useT();
  const items: [keyof typeof ART, string, string][] = [
    ["captar", t("Captar", "Source"), t("Lo que te cuentan por teléfono o en la oficina, escrito o dictado, se convierte en contacto, inmueble y visita, con los datos de más de 20 fuentes oficiales.", "What you're told on the phone or at the office, typed or dictated, becomes a contact, a property and a viewing, with data from more than 20 official sources.")],
    ["documentar", t("Documentar", "Document"), t("Lee cada documento, comprueba que es del inmueble y extrae fechas e importes. Pide lo que falta con un enlace de subida.", "It reads each document, checks it belongs to the property and extracts dates and amounts. It requests what's missing with an upload link.")],
    ["tramitar", t("Tramitar", "Handle procedures"), t("Con la autorización del propietario, te guía en los trámites ante el Ajuntament, la Generalitat y el Catastro.", "With the owner's authorisation, it guides you through procedures with the City Council, the Generalitat and the Cadastre.")],
    ["visitar", t("Visitar", "View"), t("Prepara lo que hay que confirmar. En la visita haces las fotos y dictas lo que ves; el expediente se completa solo.", "It prepares what to check. At the viewing you take photos and dictate what you see; the file completes itself.")],
    ["anunciar", t("Anunciar", "List"), t("Redacta el anuncio en castellano, catalán e inglés con datos verificados y prepara la ficha para los portales.", "It writes the listing in Spanish, Catalan and English from verified data and prepares it for the portals.")],
    ["atender", t("Atender", "Respond"), t("Redacta la respuesta a cada interesado con los datos del expediente y del anuncio.", "It drafts the reply to each enquiry with the file and listing data.")],
    ["cerrar", t("Cerrar", "Close"), t("Redacta contratos de alquiler y de arras con los datos del expediente. Tú los validas.", "It drafts tenancy and deposit contracts from the file data. You validate them.")],
    ["vigilar", t("Vigilar", "Monitor"), t("Cada paso queda registrado. Avisa antes de que caduque un documento y de los plazos legales, también en el móvil.", "Every step is recorded. It warns you before a document expires and about legal deadlines, on your phone too.")],
  ];
  return (
    <div className="eco">
      <div className="eco-head" data-reveal>
        <h3>{t("Del primer contacto a la firma", "From first contact to signing")}</h3>
        <Link href="/panel/alta" className="eco-pill">{t("Probar 30 días gratis", "Try it free for 30 days")}</Link>
      </div>
      <div className="eco-grid" tabIndex={0} role="region" aria-label={t("Del primer contacto a la firma", "From first contact to signing")}>
        {items.map(([k, title, text], i) => (
          <article key={k} className="eco-card" data-reveal style={{ "--d": `${(i % 4) * 0.08}s` } as React.CSSProperties}>
            <svg className="eco-art" viewBox="0 0 240 160" aria-hidden="true">{ART[k]}</svg>
            <div><h4>{title}</h4><p>{text}</p></div>
          </article>
        ))}
      </div>
    </div>
  );
}

import Link from "@/i18n/Link";

/** Bloque de carga con brillo que recorre la forma del contenido que va a llegar. */
export function Sk({ w = "100%", h = 14, r, className }: { w?: number | string; h?: number | string; r?: string; className?: string }) {
  return <span className={className ? `sk ${className}` : "sk"} style={{ width: w, height: h, borderRadius: r }} aria-hidden="true" />;
}

/** Envoltorio de una página en carga: anunciado una vez a los lectores de pantalla. */
export function SkPage({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="sk-page" role="status" aria-live="polite"><span className="sr-only">{label}</span>{children}</div>;
}

/** Cabecera de página en carga (título, subtítulo y acciones). */
export function SkHead({ actions = 2 }: { actions?: number }) {
  return (
    <div className="pg-head">
      <div className="sk-col"><Sk w={220} h={34} /><Sk w={340} h={14} /></div>
      {actions > 0 && <div className="pg-actions">{Array.from({ length: actions }, (_, i) => <Sk key={i} w={130} h={40} r="var(--r-btn)" />)}</div>}
    </div>
  );
}

/** Tabla en carga: cabecera y filas con anchos que varían para que no parezca una rejilla. */
export function SkTable({ rows = 8, cols = 5 }: { rows?: number; cols?: number }) {
  const widths = ["70%", "45%", "55%", "40%", "60%", "50%"];
  const grid = { gridTemplateColumns: `2.2fr repeat(${cols - 1}, 1fr)` };
  return (
    <div className="tbl-wrap sk-table">
      <div className="sk-row sk-th" style={grid}>{Array.from({ length: cols }, (_, c) => <Sk key={c} w="50%" h={10} />)}</div>
      {Array.from({ length: rows }, (_, r) => (
        <div key={r} className="sk-row" style={grid}>{Array.from({ length: cols }, (_, c) => <span key={c} className="sk-col"><Sk w={widths[(r + c) % widths.length]} h={12} />{c === 0 && <Sk w="35%" h={10} />}</span>)}</div>
      ))}
    </div>
  );
}

/** Tarjeta en carga con título y unas líneas. */
export function SkCard({ lines = 4, tall }: { lines?: number; tall?: boolean }) {
  return (
    <div className="dcard sk-col" style={tall ? { minHeight: 280 } : undefined}>
      <Sk w="40%" h={18} />
      <Sk w="65%" h={12} />
      <div className="sk-col" style={{ marginTop: 10 }}>{Array.from({ length: lines }, (_, i) => <Sk key={i} h={44} r="var(--r-md)" />)}</div>
    </div>
  );
}

/**
 * Estado vacío: qué es esto, por qué está vacío y la acción para empezar.
 * Las acciones son [texto, enlace]; la primera es la principal.
 */
export function EmptyState({ icon, title, text, actions = [] }: { icon?: React.ReactNode; title: string; text?: React.ReactNode; actions?: [string, string][] }) {
  return (
    <div className="empty card">
      {icon && <span className="empty-ic" aria-hidden="true">{icon}</span>}
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {actions.length > 0 && (
        <div className="empty-actions">{actions.map(([label, href], i) => <Link key={`${i}-${href}`} href={href} className={i === 0 ? "btn acc" : "btn ghost"}>{label}</Link>)}</div>
      )}
    </div>
  );
}

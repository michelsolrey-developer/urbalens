import type { Check } from "@/lib/report/types";
import { levelChip } from "@/lib/format";

export function CheckList({ checks }: { checks: Check[] }) {
  if (!checks.length) return <p className="muted">Sin comprobaciones en este bloque.</p>;
  return (
    <div className="checks">
      {checks.map((c) => {
        const [cls, label] = levelChip[c.level];
        return (
          <div key={c.id} className={`card check ${c.level}`}>
            <div className="top"><h4>{c.title}</h4><span className={`chip ${cls}`}><i />{label}</span></div>
            <p>{c.detail}</p>
            <div className="src">Fuente: {c.source}{c.url && <> · <a href={c.url} target="_blank" rel="noopener noreferrer">Consultar</a></>}</div>
            {c.ask && <div className="ask"><b>Pregunta en la visita:</b> {c.ask}</div>}
          </div>
        );
      })}
    </div>
  );
}

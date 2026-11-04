import type { Check } from "@/lib/report/types";
import { levelChipFor } from "@/lib/format";
import { makeT, type Lang } from "@/i18n/core";

export function CheckList({ checks, lang = "es" }: { checks: Check[]; lang?: Lang }) {
  const t = makeT(lang);
  if (!checks.length) return <p className="muted">{t("Sin comprobaciones en este bloque.", "No checks in this section.")}</p>;
  return (
    <div className="checks">
      {checks.map((c) => {
        const [cls, label] = levelChipFor(lang)[c.level];
        return (
          <div key={c.id} className={`card check ${c.level}`}>
            <div className="top"><h4>{c.title}</h4><span className={`chip ${cls}`}><i />{label}</span></div>
            <p>{c.detail}</p>
            <div className="src">{t("Fuente:", "Source:")} {c.source}{c.url && <> · <a href={c.url} target="_blank" rel="noopener noreferrer">{t("Consultar", "Check")}</a></>}</div>
            {c.ask && <div className="ask"><b>{t("Pregunta en la visita:", "Ask at the viewing:")}</b> {c.ask}</div>}
          </div>
        );
      })}
    </div>
  );
}

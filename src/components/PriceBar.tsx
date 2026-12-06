import type { PriceBar as Bar } from "@/lib/report/questions";
import { makeT, type Lang } from "@/i18n/core";

/**
 * El precio pedido sobre una escala con el valor tasado medio de la zona y el de hace un año.
 * Se lee sin color: cada marca tiene su etiqueta y la cifra. Para lectores de pantalla, una frase.
 */
export function PriceBar({ bar, lang = "es" }: { bar: Bar; lang?: Lang }) {
  const t = makeT(lang);
  const n = (x: number) => String(Math.round(x)).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "en" ? "," : ".");
  const vals = [bar.ask, bar.ref, bar.prev ?? bar.ref];
  const lo = Math.min(...vals) * 0.85, hi = Math.max(...vals) * 1.12;
  const at = (v: number) => `${(((v - lo) / (hi - lo)) * 100).toFixed(1)}%`;
  const diff = Math.round((bar.ask / bar.ref - 1) * 100);
  const label = t(
    `Este piso: ${n(bar.ask)} €/m². Valor tasado medio de la zona: ${n(bar.ref)} €/m²${bar.prev ? `; hace un año, ${n(bar.prev)} €/m²` : ""}. Diferencia: ${diff > 0 ? "+" : ""}${diff} %.`,
    `This flat: ${n(bar.ask)} €/m². Area average appraised value: ${n(bar.ref)} €/m²${bar.prev ? `; a year ago, ${n(bar.prev)} €/m²` : ""}. Difference: ${diff > 0 ? "+" : ""}${diff}%.`,
  );
  return (
    <figure className="pbar" role="img" aria-label={label}>
      <div className="pbar-nums" aria-hidden="true">
        <div><small>{t("Este piso", "This flat")}</small><b>{n(bar.ask)} <i>€/m²</i></b></div>
        <div><small>{t("Valor tasado medio", "Average appraised value")}</small><b className="ref">{n(bar.ref)} <i>€/m²</i></b></div>
        <div className="pbar-diff"><small>{t("Diferencia", "Difference")}</small><b>{diff > 0 ? "+" : diff < 0 ? "−" : ""}{Math.abs(diff)} %</b></div>
      </div>
      <div className="pbar-track" aria-hidden="true">
        <span className="pbar-fill" style={{ left: at(Math.min(bar.ask, bar.ref)), width: `calc(${at(Math.max(bar.ask, bar.ref))} - ${at(Math.min(bar.ask, bar.ref))})` }} />
        {bar.prev != null && <span className="pbar-tick prev" style={{ left: at(bar.prev) }} title={t("Hace un año", "A year ago")} />}
        <span className="pbar-tick ref" style={{ left: at(bar.ref) }} />
        <span className="pbar-dot" style={{ left: at(bar.ask) }} />
      </div>
      <figcaption aria-hidden="true">
        <span><i className="k dot" />{t("Este piso", "This flat")}</span>
        <span><i className="k ref" />{t("Valor tasado medio", "Average appraised value")}</span>
        {bar.prev != null && <span><i className="k prev" />{t(`Hace un año: ${n(bar.prev)} €/m²`, `A year ago: ${n(bar.prev)} €/m²`)}</span>}
      </figcaption>
    </figure>
  );
}

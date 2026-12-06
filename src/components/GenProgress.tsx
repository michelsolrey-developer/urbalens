"use client";
import { useT } from "@/i18n/client";

/**
 * Espera mientras se genera el informe. El servidor responde de una vez, así que no inventamos qué fuente ha
 * terminado: van apareciendo las que se consultan y se marcan todas juntas cuando el informe está listo.
 */
export function GenProgress({ done }: { done: boolean }) {
  const t = useT();
  const items = [
    t("Catastro: la vivienda y el edificio", "Cadastre: the home and the building"),
    t("Pisos turísticos, inspección técnica y certificado energético", "Tourist flats, building inspection and energy certificate"),
    t("Riesgos: inundación y estado del edificio", "Risks: flooding and building condition"),
    t("Precio: valor tasado y zonas tensionadas", "Price: appraisal value and rent-controlled areas"),
    t("La zona: servicios, transporte y entorno", "The area: services, transport and surroundings"),
  ];
  return (
    <div className={`gp${done ? " is-done" : ""}`} role="status" aria-live="polite">
      <p className="gp-title">{done ? t("Informe listo. Abriéndolo…", "Report ready. Opening it…") : t("Consultando fuentes oficiales. Tarda unos segundos.", "Checking official sources. It takes a few seconds.")}</p>
      <ul>
        {items.map((x, i) => (
          <li key={x} style={{ "--i": i } as React.CSSProperties}>
            <span className="gp-mk" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg></span>
            {x}
          </li>
        ))}
      </ul>
    </div>
  );
}

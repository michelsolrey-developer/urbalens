import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ownerShortlist } from "@/lib/agency/selection";
import { FINANCING_LABEL } from "@/lib/agency/selection-core";
import { OwnerChoice } from "./OwnerChoice";
import { ownerPortalView } from "@/lib/agency/rentals";
import { OwnerPortal } from "./OwnerPortal";
import { clientPortalView } from "@/lib/agency/clients";
import { ClientPortal } from "./ClientPortal";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tu inmueble", robots: { index: false } };

const eur = (n: number) => `${Math.round(n).toLocaleString("es-ES")} €`;
const fmt = (iso: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long" }).format(new Date(iso));
const SOLV = { cumple: ["ok", "Cumple"], justo: ["warn", "Justo"], no_cumple: ["no", "No llega"], sin_datos: ["", "Sin datos"] } as const;
const DOT = { bien: "ok", neutro: "", mal: "no" } as const;

/**
 * Página del propietario: los candidatos que le envía la agencia, ordenados y con el porqué, y su respuesta.
 * Solo datos necesarios para decidir: nombre de pila e inicial, solvencia, visita y oferta.
 */
export default async function OwnerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const s = await ownerShortlist(token);
  if (!s) {
    // El mismo tipo de enlace sirve de portal del propietario de un piso alquilado (purpose «gestion»).
    const v = await ownerPortalView(token);
    if (v) return <OwnerPortal v={v} token={token} />;
    // Y el portal de un cliente con toda su cartera (purpose «cliente»).
    const c = await clientPortalView(token);
    if (!c) notFound();
    return <ClientPortal v={c} token={token} />;
  }
  const unit = s.rental ? " al mes" : "";
  return (
    <main className="vb ow">
      <header className="vb-head" style={{ borderColor: s.agency.brand_color ?? undefined }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.agency.logo_url ? <img src={s.agency.logo_url} alt={s.agency.name} /> : <b>{s.agency.name}</b>}
      </header>
      <section className="vb-card">
        <h1>{s.rental ? "Candidatos" : "Ofertas"} para {s.where}</h1>
        <p className="vb-sub">{s.owner ? `Hola, ${s.owner.split(" ")[0]}. ` : ""}{s.agency.name} te propone {s.candidates.length === 1 ? "este candidato" : `estos ${s.candidates.length} candidatos`}, ordenados de más a menos recomendable.{s.price ? ` Precio pedido: ${eur(s.price)}${unit}.` : ""}</p>
        {s.note && <p className="ow-note"><b>Nota de la inmobiliaria:</b> {s.note}</p>}
        {s.rental && <p className="ow-crit">La solvencia compara los ingresos netos acreditados con la renta. La agencia pide al menos {String(s.multiple).replace(".", ",")} veces la renta. Nunca se tienen en cuenta origen, edad, sexo ni otros rasgos personales.</p>}
        {s.expired && !s.decision && <p className="error">Este enlace ha caducado. Pide uno nuevo a la inmobiliaria.</p>}

        <ol className="ow-list">
          {s.candidates.map((c) => (
            <li key={c.leadId} className="ow-cand">
              <div className="ow-cand-h">
                <span className="ow-rank">{c.rank}</span>
                <b>{c.alias}</b>
                {c.solvency && <span className={`chip ${SOLV[c.solvency][0]}`}>{c.ratio != null ? `${String(c.ratio).replace(".", ",")} × la renta` : SOLV[c.solvency][1]}</span>}
              </div>
              {c.offer && (
                <p className="ow-offer">Ofrece <b>{eur(c.offer.amount)}{unit}</b>
                  {!s.rental && c.offer.financing ? ` · ${FINANCING_LABEL[c.offer.financing]}` : ""}
                  {c.offer.move_in ? ` · entrada el ${fmt(c.offer.move_in)}` : ""}
                  {c.offer.conditions ? ` · ${c.offer.conditions}` : ""}</p>
              )}
              {c.counter && (
                <p className="ow-offer">Tu contraoferta: <b>{eur(c.counter.amount)}{unit}</b> · pendiente de respuesta</p>
              )}
              <ul className="ow-signals">
                {c.signals.map((x) => <li key={x.text} className={DOT[x.tone]}>{x.text}</li>)}
              </ul>
              {c.blockers.length > 0 && <p className="ow-block">A tener en cuenta: {c.blockers.join(" · ").toLowerCase()}.</p>}
            </li>
          ))}
        </ol>

        {s.decision ? (
          <div className="vb-done" role="status"><b>Ya nos diste tu respuesta</b><p>{s.decision.alias ? `Prefieres seguir con ${s.decision.alias}` : "Prefieres hablarlo antes de decidir"}{s.decision.comment ? `: «${s.decision.comment}»` : "."} Si quieres cambiarla, llama a la inmobiliaria{s.agency.contact_phone ? ` (${s.agency.contact_phone})` : ""}.</p></div>
        ) : !s.expired && s.candidates.length > 0 ? (
          <OwnerChoice token={token} options={s.candidates.map((c) => ({ leadId: c.leadId, alias: c.alias }))} />
        ) : null}
      </section>
      <p className="vb-foot">Preparado con Urbalens para {s.agency.name}. Es información para ayudarte a decidir, no asesoramiento jurídico. Los datos de los candidatos son confidenciales: no los compartas.</p>
    </main>
  );
}

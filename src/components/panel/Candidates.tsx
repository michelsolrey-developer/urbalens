import Link from "@/i18n/Link";
import type { Selection } from "@/lib/agency/selection";
import { FINANCING_LABEL, isRental, ownerAlias, type Ranked, type Signal } from "@/lib/agency/selection-core";
import { DOC_LABEL } from "@/lib/agency/agents-core";
import type { OwnerDecision } from "@/lib/agency/selection";
import { createContractAction } from "@/app/panel/contract-actions";
import { clearChoiceAction, decideOfferAction } from "@/app/panel/selection-actions";
import { AiCompare, ChooseForm, CounterForm, DeclineForm, OfferForm, ShortlistForm } from "./SelectionForms";
import { makeT, type Lang } from "@/i18n/core";

const eur = (n: number) => `${Math.round(n).toLocaleString("es-ES")} €`;
const SOLV: Record<Ranked["solvency"], [string, string, string]> = {
  cumple: ["ok", "Cumple", "Meets"], justo: ["warn", "Justo", "Borderline"], no_cumple: ["no", "No llega", "Falls short"], sin_datos: ["", "Sin datos", "No data"],
};
const OFFER_ST: Record<string, [string, string]> = { abierta: ["Abierta", "Open"], aceptada: ["Aceptada", "Accepted"], rechazada: ["Rechazada", "Rejected"], retirada: ["Retirada", "Withdrawn"], superada: ["Superada", "Superseded"] };
const DOT: Record<Signal["tone"], string> = { bien: "ok", neutro: "", mal: "no" };

type Props = {
  lang: Lang;
  asset: { id: string; operation: string | null; price: number | null; chosen_reason: string | null; chosen_at: string | null };
  sel: Selection;
  links: { id: string; token: string; lead_ids: string[]; decision: OwnerDecision | null; views: number; created_at: string; expires_at: string; revoked_at: string | null }[];
  site: string;
  canSend: boolean;
};

/**
 * Selección: candidatos del inmueble comparados con datos, ordenados por reglas que se pueden leer, con la
 * recomendación de la IA a petición. La persona elige; el propietario puede elegir desde su enlace.
 */
export function Candidates({ lang, asset, sel, links, site, canSend }: Props) {
  const t = makeT(lang);
  const rental = isRental(asset.operation);
  const { ranked, chosen } = sel;
  const fmt = (iso: string) => new Date(iso).toLocaleDateString(lang === "en" ? "en-GB" : "es-ES", { day: "numeric", month: "short" });
  const ownerAnswer = links.find((l) => l.decision);
  const crit = rental
    ? t(`Ingresos de al menos ${String(sel.ctx.incomeMultiple ?? 3).replace(".", ",")} × la renta${sel.ctx.incomeMultiple ? "" : " (por defecto)"}${sel.ctx.required.length ? ` · documentos: ${sel.ctx.required.map((k) => DOC_LABEL[k]).join(", ")}` : ""} · visita hecha · oferta y fecha de entrada.`, `Income of at least ${sel.ctx.incomeMultiple ?? 3} × rent · documents · viewing done · offer and move-in date.`)
    : t("Importe de la oferta frente al precio, financiación (contado, hipoteca aprobada o en estudio), visita hecha y rapidez.", "Offer vs asking price, financing (cash, approved or pending mortgage), viewing done and responsiveness.");

  if (!ranked.length) {
    return (
      <section className="card stack" style={{ padding: 18 }}>
        <div className="auto-head"><div><div className="eyebrow">{t("Selección · la IA ordena, tú decides", "Selection · AI ranks, you decide")}</div><h2>{t("Candidatos", "Candidates")}</h2></div></div>
        <p className="muted" style={{ margin: 0 }}>{t("Aún no hay interesados en este inmueble. Llegan solos desde los portales y el correo conectado, o puedes crear una oportunidad en «Oportunidades» y vincularla a este inmueble.", "No enquiries for this property yet. They arrive from portals and the connected inbox, or you can create an opportunity and link it to this property.")}</p>
        <p style={{ margin: 0 }}><Link href="/panel/leads">{t("Ir a oportunidades", "Go to opportunities")}</Link></p>
      </section>
    );
  }

  const others = ranked.filter((r) => r.leadId !== chosen?.leadId).map((r) => ({ leadId: r.leadId, name: r.name, email: r.email }));
  const acceptedOffer = chosen?.offer ?? null;

  return (
    <div className="stack">
      {chosen && (
        <section className="card stack sel-chosen" style={{ padding: 18 }}>
          <div className="auto-head"><div><div className="eyebrow">{t("Candidato elegido", "Chosen candidate")}</div><h2>{chosen.name}</h2></div>
            <form action={clearChoiceAction}><input type="hidden" name="asset_id" value={asset.id} /><button className="btn ghost" type="submit">{t("Deshacer", "Undo")}</button></form></div>
          {asset.chosen_reason && <p style={{ margin: 0 }}>{t("Motivo:", "Reason:")} {asset.chosen_reason}</p>}
          {acceptedOffer && <p className="muted" style={{ margin: 0 }}>{rental ? t(`Renta acordada: ${eur(acceptedOffer.amount)} al mes`, `Agreed rent: ${eur(acceptedOffer.amount)}/month`) : t(`Precio: ${eur(acceptedOffer.amount)}`, `Price: ${eur(acceptedOffer.amount)}`)}{acceptedOffer.move_in ? ` · ${t("entrada", "move-in")} ${fmt(acceptedOffer.move_in)}` : ""}{acceptedOffer.status !== "aceptada" ? ` · ${t("oferta aún sin aceptar", "offer not yet accepted")}` : ""}</p>}
          <div className="sel-next">
            <form action={createContractAction}>
              <input type="hidden" name="asset_id" value={asset.id} /><input type="hidden" name="kind" value={rental ? "alquiler" : "arras"} />
              {acceptedOffer && <input type="hidden" name="amount" value={String(Math.round(acceptedOffer.amount))} />}
              {acceptedOffer?.move_in && <input type="hidden" name="start" value={acceptedOffer.move_in} />}
              <button className="btn acc" type="submit">{rental ? t("Preparar el contrato de alquiler con sus datos", "Prepare the lease with their details") : t("Preparar el contrato de arras con sus datos", "Prepare the deposit contract with their details")}</button>
            </form>
          </div>
          <DeclineForm assetId={asset.id} others={others} canSend={canSend} />
        </section>
      )}

      <section className="card stack" style={{ padding: 18 }}>
        <div className="auto-head">
          <div><div className="eyebrow">{t("Selección · la IA ordena, tú decides", "Selection · AI ranks, you decide")}</div><h2>{t(`${ranked.length} candidato${ranked.length === 1 ? "" : "s"}`, `${ranked.length} candidate${ranked.length === 1 ? "" : "s"}`)}</h2></div>
          {sel.lost > 0 && <span className="chip">{t(`${sel.lost} descartado${sel.lost === 1 ? "" : "s"}`, `${sel.lost} closed`)}</span>}
        </div>
        <p className="muted t-13" style={{ margin: 0 }}><b>{t("Cómo se ordena:", "How it's ranked:")}</b> {crit} {t("Primero quien no tiene bloqueos. Nunca cuentan origen, edad, sexo ni otros rasgos personales.", "Those without blockers first. Origin, age, sex and other personal traits never count.")} {rental && <Link href="/panel/agentes/interesados">{t("Cambiar criterios", "Change criteria")}</Link>}</p>
        {sel.why && <p className="sel-why">{sel.why}</p>}

        <div className="sel-table-wrap">
          <table className="sel-table">
            <caption className="sr-only">{t("Comparativa de candidatos", "Candidate comparison")}</caption>
            <thead><tr>
              <th scope="col">#</th><th scope="col">{t("Candidato", "Candidate")}</th>
              {rental && <th scope="col">{t("Ingresos / renta", "Income / rent")}</th>}
              {rental && <th scope="col">{t("Documentos", "Documents")}</th>}
              <th scope="col">{t("Visita", "Viewing")}</th>
              <th scope="col">{t("Oferta", "Offer")}</th>
              {!rental && <th scope="col">{t("Financiación", "Financing")}</th>}
            </tr></thead>
            <tbody>
              {ranked.map((r) => (
                <tr key={r.leadId} className={r.leadId === chosen?.leadId ? "on" : r.blockers.length ? "blocked" : undefined}>
                  <td className="sel-rank">{r.rank}</td>
                  <th scope="row"><a href={`#cand-${r.leadId}`}>{r.name}</a>{r.blockers.length > 0 && <div className="sel-block">{r.blockers.join(" · ")}</div>}</th>
                  {rental && <td><span className={`chip ${SOLV[r.solvency][0]}`}>{r.ratio != null ? `${String(r.ratio).replace(".", ",")} ×` : t(SOLV[r.solvency][1], SOLV[r.solvency][2])}</span></td>}
                  {rental && <td>{r.docsComplete ? <span className="chip ok">{t("Completos", "Complete")}</span> : r.docs.length ? <span className="chip warn">{t(`Faltan ${r.missing.length}`, `${r.missing.length} missing`)}</span> : <span className="chip">{t("Ninguno", "None")}</span>}</td>}
                  <td>{r.visited ? <span className="chip ok">{t("Hecha", "Done")}</span> : r.visitAt ? <span className="chip">{fmt(r.visitAt)}</span> : <span className="muted">—</span>}</td>
                  <td>{r.offer ? <>{eur(r.offer.amount)}{r.offer.status === "aceptada" && <span className="chip ok" style={{ marginLeft: 6 }}>{t("Aceptada", "Accepted")}</span>}{r.counter && <div className="muted t-13">{t("Contra:", "Counter:")} {eur(r.counter.amount)}</div>}</> : <span className="muted">—</span>}</td>
                  {!rental && <td>{r.offer?.financing ? FINANCING_LABEL[r.offer.financing] : <span className="muted">—</span>}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <AiCompare assetId={asset.id} />
      </section>

      <div className="sel-cards">
        {ranked.map((r) => (
          <article key={r.leadId} id={`cand-${r.leadId}`} className={`card stack sel-card${r.leadId === chosen?.leadId ? " on" : ""}`}>
            <header className="sel-card-h">
              <span className="sel-rank">{r.rank}</span>
              <div><b>{r.name}</b><div className="muted t-13">{[r.source, r.email, r.phone].filter(Boolean).join(" · ")}</div></div>
              {r.leadId === chosen?.leadId && <span className="chip ok">{t("Elegido", "Chosen")}</span>}
            </header>
            <ul className="sel-signals">
              {r.signals.map((s) => <li key={s.text} className={DOT[s.tone]}><span>{s.text}</span><small>{s.source}</small></li>)}
            </ul>
            {r.offer && (
              <div className="sel-offer">
                <div><b>{t("Oferta", "Offer")}: {eur(r.offer.amount)}{rental ? t(" al mes", "/month") : ""}</b>
                  <span className="muted t-13"> · {fmt(r.offer.created_at)}{r.offer.valid_until ? ` · ${t("válida hasta", "valid until")} ${fmt(r.offer.valid_until)}` : ""}{r.offer.conditions ? ` · ${r.offer.conditions}` : ""}</span></div>
                {r.counter && <div className="t-13">{t("Contraoferta del propietario:", "Owner's counter-offer:")} <b>{eur(r.counter.amount)}</b>{r.counter.conditions ? ` · ${r.counter.conditions}` : ""}</div>}
                {r.offer.status === "abierta" && (
                  <div className="sel-offer-act">
                    <form action={decideOfferAction}><input type="hidden" name="asset_id" value={asset.id} /><input type="hidden" name="offer_id" value={r.offer.id} /><input type="hidden" name="status" value="aceptada" /><button className="btn" type="submit">{t("Aceptar", "Accept")}</button></form>
                    <form action={decideOfferAction}><input type="hidden" name="asset_id" value={asset.id} /><input type="hidden" name="offer_id" value={r.offer.id} /><input type="hidden" name="status" value="rechazada" /><button className="btn ghost" type="submit">{t("Rechazar", "Reject")}</button></form>
                  </div>
                )}
                {r.offer.status === "abierta" && <CounterForm assetId={asset.id} offerId={r.offer.id} rental={rental} />}
                {r.counter?.status === "abierta" && (
                  <div className="sel-offer-act">
                    <span className="t-13 muted">{t("¿El interesado acepta la contraoferta?", "Does the buyer accept the counter-offer?")}</span>
                    <form action={decideOfferAction}><input type="hidden" name="asset_id" value={asset.id} /><input type="hidden" name="offer_id" value={r.counter.id} /><input type="hidden" name="status" value="aceptada" /><button className="btn" type="submit">{t("Sí, acepta", "Yes")}</button></form>
                    <form action={decideOfferAction}><input type="hidden" name="asset_id" value={asset.id} /><input type="hidden" name="offer_id" value={r.counter.id} /><input type="hidden" name="status" value="rechazada" /><button className="btn ghost" type="submit">{t("No", "No")}</button></form>
                  </div>
                )}
              </div>
            )}
            <div className="sel-card-act">
              <OfferForm assetId={asset.id} leadId={r.leadId} rental={rental} />
              {r.leadId !== chosen?.leadId && <ChooseForm assetId={asset.id} leadId={r.leadId} alias={r.name.split(" ")[0]} />}
              {r.missing.length > 0 && <span className="muted t-13">{t("Falta:", "Missing:")} {r.missing.map((k) => DOC_LABEL[k]).join(", ")}</span>}
            </div>
          </article>
        ))}
      </div>

      <section className="card stack" style={{ padding: 18 }}>
        <div className="auto-head"><div><div className="eyebrow">{t("Propietario", "Owner")}</div><h2>{t("Que el propietario elija", "Let the owner choose")}</h2></div></div>
        <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("Le enviamos un enlace con los candidatos que marques, ordenados y con el motivo de cada posición. Solo ve el nombre de pila y la inicial, la solvencia, si ha visitado y la oferta: ni documentos, ni empleador, ni datos de contacto.", "We send them a link with the candidates you tick, ranked with the reason for each position. They only see first name and initial, solvency, whether they've viewed and the offer: no documents, employer or contact details.")}</p>
        {ownerAnswer?.decision && (
          <p className="sel-owner-answer">{ownerAnswer.decision.alias ? t(`El propietario prefiere a ${ownerAnswer.decision.alias}`, `The owner prefers ${ownerAnswer.decision.alias}`) : t("El propietario prefiere hablarlo antes de decidir", "The owner would like to talk before deciding")}{ownerAnswer.decision.comment ? `: «${ownerAnswer.decision.comment}»` : "."} <span className="muted t-13">({fmt(ownerAnswer.decision.at)})</span></p>
        )}
        <ShortlistForm assetId={asset.id} candidates={ranked.slice(0, 8).map((r) => ({ leadId: r.leadId, label: `${r.name} → ${ownerAlias(r.name)}`, rank: r.rank }))} />
        {links.length > 0 && (
          <ul className="doclist">{links.slice(0, 5).map((l) => {
            const gone = !!l.revoked_at || new Date(l.expires_at) < new Date();
            return <li key={l.id}><div><b>{t(`${l.lead_ids.length} candidato${l.lead_ids.length === 1 ? "" : "s"}`, `${l.lead_ids.length} candidate${l.lead_ids.length === 1 ? "" : "s"}`)}</b> · <span className="muted t-13">{fmt(l.created_at)} · {l.views ? t(`visto ${l.views} ${l.views === 1 ? "vez" : "veces"}`, `viewed ${l.views}×`) : t("sin abrir", "not opened")}{l.decision ? ` · ${t("respondido", "answered")}` : ""}{gone ? ` · ${t("caducado", "expired")}` : ""}</span></div>{!gone && <a className="t-13" href={`${site}/propietario/${l.token}`} target="_blank" rel="noreferrer">{t("Ver como el propietario", "View as the owner")}</a>}</li>;
          })}</ul>
        )}
      </section>

      {sel.history.length > 0 && (
        <section className="card stack" style={{ padding: 18 }}>
          <h2 style={{ margin: 0 }}>{t("Historial de ofertas", "Offer history")}</h2>
          <ol className="sel-history">
            {sel.history.map((o) => {
              const who = ranked.find((r) => r.leadId === o.lead_id)?.name ?? t("Candidato descartado", "Closed candidate");
              return <li key={o.id}><span className="muted t-13">{fmt(o.created_at)}</span> <b>{o.party === "propietario" ? t("Propietario", "Owner") : who}</b> · {eur(o.amount)}{o.financing && !rental ? ` · ${FINANCING_LABEL[o.financing]}` : ""} · <span className={`chip ${o.status === "aceptada" ? "ok" : o.status === "rechazada" ? "no" : ""}`}>{t(...OFFER_ST[o.status])}</span></li>;
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

"use client";
import { useActionState, useState } from "react";
import { useT } from "@/i18n/client";
import { Msg, Submit } from "./Forms";
import { CopyField } from "./CopyField";
import { addOfferAction, chooseAction, counterOfferAction, declineOthersAction, shortlistAction } from "@/app/panel/selection-actions";

function OfferFields({ rental }: { rental: boolean }) {
  const t = useT();
  return (
    <div className="form-grid">
      <label className="field">{rental ? t("Renta mensual (€)", "Monthly rent (€)") : t("Importe (€)", "Amount (€)")}<input className="input" name="amount" inputMode="numeric" required /></label>
      {rental ? (
        <label className="field">{t("Fecha de entrada", "Move-in date")}<input className="input" name="move_in" type="date" /></label>
      ) : (
        <label className="field">{t("Financiación", "Financing")}
          <select className="input" name="financing" defaultValue="sin_definir">
            <option value="contado">{t("Al contado", "Cash")}</option>
            <option value="hipoteca_aprobada">{t("Hipoteca aprobada", "Mortgage approved")}</option>
            <option value="hipoteca_en_estudio">{t("Hipoteca en estudio", "Mortgage pending")}</option>
            <option value="sin_definir">{t("Sin definir", "Not defined")}</option>
          </select>
        </label>
      )}
      {rental && <label className="field">{t("Meses de garantía", "Months of guarantee")}<input className="input" name="deposit_months" inputMode="decimal" placeholder="1" /></label>}
      <label className="field">{t("Válida hasta", "Valid until")}<input className="input" name="valid_until" type="date" /></label>
      <label className="field" style={{ gridColumn: "1 / -1" }}>{t("Condiciones", "Conditions")}<input className="input" name="conditions" maxLength={1000} placeholder={rental ? t("Ej.: con mascota, entrada el día 1", "E.g.: with a pet, move in on the 1st") : t("Ej.: sujeta a tasación, arras del 10 %", "E.g.: subject to valuation, 10% deposit")} /></label>
    </div>
  );
}

/** Registrar la oferta de un interesado. */
export function OfferForm({ assetId, leadId, rental }: { assetId: string; leadId: string; rental: boolean }) {
  const t = useT();
  const [s, action] = useActionState(addOfferAction, {});
  return (
    <details className="sel-more">
      <summary>{t("Registrar oferta", "Record an offer")}</summary>
      <form action={action} className="stack" style={{ gap: 10, marginTop: 10 }}>
        <input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="lead_id" value={leadId} />
        <OfferFields rental={rental} />
        <div><Submit pending={t("Guardando…", "Saving…")}>{t("Guardar oferta", "Save offer")}</Submit></div>
        <Msg s={s} />
      </form>
    </details>
  );
}

/** Contraoferta del propietario a una oferta abierta. */
export function CounterForm({ assetId, offerId, rental }: { assetId: string; offerId: string; rental: boolean }) {
  const t = useT();
  const [s, action] = useActionState(counterOfferAction, {});
  return (
    <details className="sel-more">
      <summary>{t("Contraoferta del propietario", "Owner's counter-offer")}</summary>
      <form action={action} className="stack" style={{ gap: 10, marginTop: 10 }}>
        <input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="offer_id" value={offerId} />
        <OfferFields rental={rental} />
        <div><Submit pending={t("Guardando…", "Saving…")}>{t("Guardar contraoferta", "Save counter-offer")}</Submit></div>
        <Msg s={s} />
      </form>
    </details>
  );
}

/** Elegir candidato, con el motivo (queda en el expediente y en el registro). */
export function ChooseForm({ assetId, leadId, alias }: { assetId: string; leadId: string; alias: string }) {
  const t = useT();
  const [s, action] = useActionState(chooseAction, {});
  return (
    <details className="sel-more">
      <summary className="sel-choose">{t(`Elegir a ${alias}`, `Choose ${alias}`)}</summary>
      <form action={action} className="stack" style={{ gap: 10, marginTop: 10 }}>
        <input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="lead_id" value={leadId} />
        <label className="field">{t("Motivo (opcional)", "Reason (optional)")}<input className="input" name="reason" maxLength={500} placeholder={t("Ej.: mejor solvencia y puede entrar el día 1", "E.g.: best solvency and can move in on the 1st")} /></label>
        <div><Submit pending={t("Eligiendo…", "Choosing…")}>{t("Confirmar elección", "Confirm choice")}</Submit></div>
        <Msg s={s} />
      </form>
    </details>
  );
}

type Manual = { name: string; email: string | null; phone: string | null; message: string };

/** Cerrar a los no elegidos: marcar como perdidos y avisarles (por correo si está conectado; si no, el texto para copiar). */
export function DeclineForm({ assetId, others, canSend }: { assetId: string; others: { leadId: string; name: string; email: string | null }[]; canSend: boolean }) {
  const t = useT();
  const [s, action] = useActionState(declineOthersAction, {});
  const manual = (s.data?.manual ?? []) as Manual[];
  if (!others.length && !manual.length) return null;
  return (
    <form action={action} className="stack sel-decline" style={{ gap: 10 }}>
      <input type="hidden" name="asset_id" value={assetId} />
      <b>{t("Cerrar al resto de candidatos", "Close the other candidates")}</b>
      <ul className="sel-checks">
        {others.map((o) => (
          <li key={o.leadId}><label><input type="checkbox" name="lead_ids" value={o.leadId} defaultChecked /> {o.name}{!o.email && <span className="muted t-13"> · {t("sin email", "no email")}</span>}</label></li>
        ))}
      </ul>
      {canSend ? (
        <label className="t-13"><input type="checkbox" name="send" value="1" defaultChecked /> {t("Enviarles un aviso amable desde el correo de la agencia", "Send them a kind note from the agency email")}</label>
      ) : (
        <p className="muted t-13" style={{ margin: 0 }}>{t("Sin correo conectado: te dejamos el mensaje para copiarlo.", "No email connected: we'll give you the message to copy.")}</p>
      )}
      <div><Submit pending={t("Cerrando…", "Closing…")}>{t("Cerrar candidaturas", "Close applications")}</Submit></div>
      <Msg s={s} />
      {manual.map((x) => (
        <div key={x.name} className="stack" style={{ gap: 4 }}>
          <span className="t-13"><b>{x.name}</b>{x.email ? ` · ${x.email}` : x.phone ? ` · ${x.phone}` : ""}</span>
          <CopyField value={x.message} multiline />
        </div>
      ))}
    </form>
  );
}

/** Elegir hasta 5 candidatos y crear el enlace para el propietario. */
export function ShortlistForm({ assetId, candidates }: { assetId: string; candidates: { leadId: string; label: string; rank: number }[] }) {
  const t = useT();
  const [s, action] = useActionState(shortlistAction, {});
  const [n, setN] = useState(Math.min(3, candidates.length));
  return (
    <form action={action} className="stack" style={{ gap: 10 }} onChange={(e) => setN((e.currentTarget as HTMLFormElement).querySelectorAll("input[name=lead_ids]:checked").length)}>
      <input type="hidden" name="asset_id" value={assetId} />
      <ul className="sel-checks">
        {candidates.map((c) => (
          <li key={c.leadId}><label><input type="checkbox" name="lead_ids" value={c.leadId} defaultChecked={c.rank <= 3} /> {c.rank}. {c.label}</label></li>
        ))}
      </ul>
      <label className="field">{t("Nota para el propietario (opcional)", "Note for the owner (optional)")}<input className="input" name="note" maxLength={1000} /></label>
      <div><Submit pending={t("Preparando…", "Preparing…")}>{t(`Preparar enlace con ${n} candidato${n === 1 ? "" : "s"}`, `Prepare link with ${n} candidate${n === 1 ? "" : "s"}`)}</Submit></div>
      <Msg s={s} />
      {typeof s.data?.link === "string" && (<>
        <CopyField value={s.data.link} />
        {typeof s.data.text === "string" && <CopyField value={s.data.text} multiline />}
        {typeof s.data.email === "string" && <a className="btn ghost" href={`mailto:${s.data.email}?subject=${encodeURIComponent(t("Candidatos para tu inmueble", "Candidates for your property"))}&body=${encodeURIComponent(String(s.data.text ?? ""))}`}>{t("Abrir en tu correo", "Open in your email")}</a>}
      </>)}
    </form>
  );
}

type Ai = { resumen: string; recomendacion: string; preguntas: string[]; riesgos: string[] };

/** La IA compara los candidatos y recomienda; la persona decide. */
export function AiCompare({ assetId }: { assetId: string }) {
  const t = useT();
  const [st, setSt] = useState<{ busy: boolean; out: Ai | null; error: string | null }>({ busy: false, out: null, error: null });
  async function go() {
    setSt({ busy: true, out: null, error: null });
    const r = await fetch(`/api/panel/inmuebles/${assetId}/candidatos`, { method: "POST" }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    setSt({ busy: false, out: r?.ok ? (j as Ai) : null, error: r?.ok ? null : (j as { error?: string }).error ?? t("No se ha podido comparar ahora.", "Couldn't compare right now.") });
  }
  return (
    <div className="stack sel-ai" style={{ gap: 8 }} aria-live="polite">
      <div><button type="button" className="btn" onClick={go} disabled={st.busy}>{st.busy ? t("Comparando…", "Comparing…") : st.out ? t("Volver a comparar", "Compare again") : t("Pedir a la IA que los compare", "Ask the AI to compare them")}</button></div>
      {st.error && <p className="error" style={{ margin: 0 }}>{st.error}</p>}
      {st.out && (
        <div className="sel-ai-out">
          <span className="sel-tag ia">{t("IA · recomienda, no decide", "AI · recommends, doesn't decide")}</span>
          <p>{st.out.resumen}</p>
          <p><b>{t("Recomendación:", "Recommendation:")}</b> {st.out.recomendacion}</p>
          {!!st.out.preguntas.length && <><b className="t-13">{t("Antes de decidir, pregunta o pide:", "Before deciding, ask for:")}</b><ul>{st.out.preguntas.map((q) => <li key={q}>{q}</li>)}</ul></>}
          {!!st.out.riesgos.length && <><b className="t-13">{t("Riesgos:", "Risks:")}</b><ul>{st.out.riesgos.map((q) => <li key={q}>{q}</li>)}</ul></>}
        </div>
      )}
    </div>
  );
}

"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Msg, Submit } from "./Forms";
import { CopyField } from "./CopyField";
import type { ActionState } from "@/app/panel/actions";
import { draftReportAction, incidentAction, incidentUpdateAction, paymentAction, portalAction, rentUpdateAction, saveReportAction, sendReportAction } from "@/app/panel/rentals-actions";

/** Mensaje devuelto por la acción (texto para copiar, correo, enlace). */
function Extra({ s, subject }: { s: ActionState; subject: string }) {
  const t = useT();
  return (<>
    {typeof s.data?.link === "string" && <CopyField value={s.data.link} />}
    {typeof s.data?.text === "string" && <CopyField value={s.data.text} multiline />}
    {typeof s.data?.email === "string" && typeof s.data?.text === "string" && <a className="btn ghost sm" href={`mailto:${s.data.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(s.data.text)}`}>{t("Abrir en tu correo", "Open in your email")}</a>}
  </>);
}

export function PaymentForm({ contractId, period, due }: { contractId: string; period: string; due: number }) {
  const t = useT();
  const [s, action] = useActionState(paymentAction, {});
  return (
    <form action={action} className="rt-inline">
      <input type="hidden" name="contract_id" value={contractId} />
      <input type="hidden" name="period" value={period} />
      <label className="sr-only" htmlFor={`paid-${period}`}>{t("Importe cobrado", "Amount received")}</label>
      <input id={`paid-${period}`} className="input" name="paid" inputMode="decimal" defaultValue={String(due).replace(".", ",")} style={{ width: 110 }} />
      <label className="sr-only" htmlFor={`at-${period}`}>{t("Fecha de cobro", "Date received")}</label>
      <input id={`at-${period}`} className="input" name="paid_at" type="date" style={{ width: 150 }} />
      <Submit pending="…">{t("Cobrado", "Received")}</Submit>
      <Msg s={s} />
    </form>
  );
}

export function RentUpdateForm({ contractId, next, ipcUrl, iravUrl }: { contractId: string; next: string | null; ipcUrl: string; iravUrl: string }) {
  const t = useT();
  const [s, action] = useActionState(rentUpdateAction, {});
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      <input type="hidden" name="contract_id" value={contractId} />
      <div className="form-grid">
        <label className="field">{t("Índice", "Index")}
          <select className="input" name="index" defaultValue="irav">
            <option value="irav">{t("IRAV (contratos desde 2025)", "IRAV (contracts from 2025)")}</option>
            <option value="ipc">IPC</option>
            <option value="pactado">{t("Lo pactado en el contrato", "As agreed in the contract")}</option>
            <option value="otro">{t("Otro", "Other")}</option>
          </select>
        </label>
        <label className="field">{t("Variación (%)", "Change (%)")}<input className="input" name="pct" inputMode="decimal" placeholder="2,2" required /></label>
        <label className="field">{t("Se aplica desde", "Applies from")}<input className="input" name="effective" type="date" defaultValue={next ?? ""} required /></label>
        <label className="field">{t("Referencia consultada", "Reference checked")}<input className="input" name="ref" maxLength={300} placeholder={t("Ej.: IRAV de octubre de 2026, INE", "E.g.: IRAV October 2026, INE")} /></label>
      </div>
      <p className="muted t-13" style={{ margin: 0 }}>{t("Consulta el dato oficial antes de aplicarlo:", "Check the official figure before applying it:")} <a href={iravUrl} target="_blank" rel="noreferrer">IRAV · INE</a> · <a href={ipcUrl} target="_blank" rel="noreferrer">{t("Calculadora del IPC · INE", "CPI calculator · INE")}</a>. {t("Urbalens no calcula el índice por ti.", "Urbalens doesn't compute the index for you.")}</p>
      <div><Submit pending={t("Guardando…", "Saving…")}>{t("Aplicar la actualización", "Apply the update")}</Submit></div>
      <Msg s={s} />
      <Extra s={s} subject={t("Actualización de la renta", "Rent update")} />
    </form>
  );
}

export function IncidentForm({ contractId }: { contractId: string }) {
  const t = useT();
  const [s, action] = useActionState(incidentAction, {});
  return (
    <details className="sel-more">
      <summary>{t("Nueva incidencia", "New issue")}</summary>
      <form action={action} className="stack" style={{ gap: 10, marginTop: 10 }}>
        <input type="hidden" name="contract_id" value={contractId} />
        <div className="form-grid">
          <label className="field" style={{ gridColumn: "1 / -1" }}>{t("Qué pasa", "What's wrong")}<input className="input" name="title" required minLength={3} maxLength={160} placeholder={t("Ej.: La caldera no enciende", "E.g.: The boiler won't start")} /></label>
          <label className="field">{t("Quién avisa", "Reported by")}
            <select className="input" name="reported_by" defaultValue="inquilino"><option value="inquilino">{t("Inquilino", "Tenant")}</option><option value="propietario">{t("Propietario", "Owner")}</option><option value="agencia">{t("Agencia", "Agency")}</option></select>
          </label>
          <label className="field">{t("Urgencia", "Urgency")}
            <select className="input" name="urgency" defaultValue="normal"><option value="normal">{t("Normal", "Normal")}</option><option value="urgente">{t("Urgente (agua, gas, luz, cerradura)", "Urgent (water, gas, power, lock)")}</option></select>
          </label>
          <label className="field" style={{ gridColumn: "1 / -1" }}>{t("Detalle", "Details")}<textarea className="input txt" name="description" rows={3} maxLength={2000} /></label>
        </div>
        <div><Submit pending={t("Guardando…", "Saving…")}>{t("Abrir incidencia", "Open issue")}</Submit></div>
        <Msg s={s} />
      </form>
    </details>
  );
}

export function IncidentEdit({ contractId, id, status, supplier, estimate, final, payer, threshold }: { contractId: string; id: string; status: string; supplier: string | null; estimate: number | null; final: number | null; payer: string | null; threshold: number }) {
  const t = useT();
  const [s, action] = useActionState(incidentUpdateAction, {});
  return (
    <details className="sel-more">
      <summary>{t("Presupuesto, proveedor y estado", "Quote, supplier and status")}</summary>
      <form action={action} className="stack" style={{ gap: 10, marginTop: 10 }}>
        <input type="hidden" name="contract_id" value={contractId} /><input type="hidden" name="incident_id" value={id} />
        <div className="form-grid">
          <label className="field">{t("Proveedor", "Supplier")}<input className="input" name="supplier" defaultValue={supplier ?? ""} maxLength={160} /></label>
          <label className="field">{t("Presupuesto (€)", "Quote (€)")}<input className="input" name="estimate" inputMode="decimal" defaultValue={estimate ?? ""} /></label>
          <label className="field">{t("Coste final (€)", "Final cost (€)")}<input className="input" name="final" inputMode="decimal" defaultValue={final ?? ""} /></label>
          <label className="field">{t("Lo paga", "Paid by")}
            <select className="input" name="payer" defaultValue={payer ?? ""}><option value="">{t("Sin decidir", "Undecided")}</option><option value="propietario">{t("Propietario", "Owner")}</option><option value="inquilino">{t("Inquilino", "Tenant")}</option><option value="comunidad">{t("Comunidad", "Building")}</option><option value="seguro">{t("Seguro", "Insurance")}</option></select>
          </label>
          <label className="field">{t("Estado", "Status")}
            <select className="input" name="status" defaultValue={status === "aprobada" || status === "rechazada" ? "" : status}>
              {(status === "aprobada" || status === "rechazada") && <option value="">{t("Sin cambios", "No change")}</option>}
              <option value="abierta">{t("Abierta", "Open")}</option><option value="en_curso">{t("En reparación", "Being repaired")}</option><option value="resuelta">{t("Resuelta", "Resolved")}</option>
            </select>
          </label>
        </div>
        <p className="muted t-13" style={{ margin: 0 }}>{t(`Por encima de ${threshold.toLocaleString("es-ES")} € se pide el visto bueno del propietario antes de reparar.`, `Above €${threshold.toLocaleString("en")} the owner's approval is requested before repairing.`)}</p>
        <div><Submit pending={t("Guardando…", "Saving…")}>{t("Guardar", "Save")}</Submit></div>
        <Msg s={s} />
        <Extra s={s} subject={t("Presupuesto para aprobar", "Quote to approve")} />
      </form>
    </details>
  );
}

export function PortalForm({ contractId, assetId, label }: { contractId: string; assetId: string; label: string }) {
  const [s, action] = useActionState(portalAction, {});
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="contract_id" value={contractId} /><input type="hidden" name="asset_id" value={assetId} />
      <div><Submit pending="…">{label}</Submit></div>
      <Msg s={s} />
      <Extra s={s} subject="" />
    </form>
  );
}

export function DraftReportForm({ contractId, periods }: { contractId: string; periods: { value: string; label: string }[] }) {
  const t = useT();
  const [s, action] = useActionState(draftReportAction, {});
  return (
    <form action={action} className="rt-inline">
      <input type="hidden" name="contract_id" value={contractId} />
      <label className="sr-only" htmlFor="rep-period">{t("Mes", "Month")}</label>
      <select id="rep-period" className="input" name="period" defaultValue={periods[0]?.value}>{periods.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}</select>
      <Submit pending={t("Redactando…", "Drafting…")}>{t("Preparar con IA", "Draft with AI")}</Submit>
      <Msg s={s} />
    </form>
  );
}

export function ReportEditor({ contractId, id, draft, status, canApprove }: { contractId: string; id: string; draft: string; status: string; canApprove: boolean }) {
  const t = useT();
  const [s, save] = useActionState(saveReportAction, {});
  const [s2, send] = useActionState(sendReportAction, {});
  if (status === "enviado") return <p className="ag-draft-ro">{draft}</p>;
  return (
    <div className="stack" style={{ gap: 10 }}>
      <form action={save} className="stack" style={{ gap: 10 }}>
        <input type="hidden" name="contract_id" value={contractId} /><input type="hidden" name="report_id" value={id} />
        <label className="field">{t("Texto del informe", "Report text")}<textarea className="input txt" name="draft" rows={12} maxLength={6000} defaultValue={draft} readOnly={status === "aprobado"} /></label>
        {status === "borrador" && (
          <div className="rt-inline">
            <button className="btn ghost" type="submit" name="approve" value="0">{t("Guardar cambios", "Save changes")}</button>
            {canApprove && <button className="btn" type="submit" name="approve" value="1">{t("Aprobar", "Approve")}</button>}
          </div>
        )}
        <Msg s={s} />
      </form>
      {status === "aprobado" && canApprove && (
        <form action={send} className="stack" style={{ gap: 8 }}>
          <input type="hidden" name="contract_id" value={contractId} /><input type="hidden" name="report_id" value={id} />
          <div><Submit pending={t("Enviando…", "Sending…")}>{t("Enviar al propietario", "Send to the owner")}</Submit></div>
          <Msg s={s2} />
          <Extra s={s2} subject={t("Informe mensual de tu alquiler", "Monthly report on your rental")} />
        </form>
      )}
    </div>
  );
}

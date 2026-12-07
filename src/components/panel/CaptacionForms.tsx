"use client";
import { useActionState } from "react";
import { useT } from "@/i18n/client";
import { Msg, Submit } from "./Forms";
import { CopyField } from "./CopyField";
import { addOwnerAction, proposalAction } from "@/app/panel/captacion-actions";

/** Alta rápida de un propietario: lo mínimo para preparar la propuesta con los datos oficiales. */
export function AddOwnerForm() {
  const t = useT();
  const [s, action] = useActionState(addOwnerAction, {});
  return (
    <form action={action} className="stack" style={{ gap: 12 }}>
      <div className="form-grid">
        <label className="field">{t("Nombre del propietario", "Owner's name")}<input className="input" name="name" required maxLength={120} autoComplete="off" /></label>
        <label className="field">{t("Operación", "Operation")}
          <select className="input" name="operation" defaultValue="venta">
            <option value="venta">{t("Venta", "Sale")}</option>
            <option value="alquiler">{t("Alquiler", "Rental")}</option>
            <option value="alquiler_temporada">{t("Alquiler de temporada", "Seasonal rental")}</option>
          </select>
        </label>
        <label className="field">{t("Email", "Email")}<input className="input" name="email" type="email" maxLength={160} autoComplete="off" /></label>
        <label className="field">{t("Teléfono", "Phone")}<input className="input" name="phone" inputMode="tel" maxLength={30} autoComplete="off" /></label>
        <label className="field" style={{ gridColumn: "1 / -1" }}>{t("Dirección del inmueble", "Property address")}<input className="input" name="address" required maxLength={240} placeholder={t("Calle, número y municipio", "Street, number and town")} /></label>
        <label className="field">{t("Planta", "Floor")}<input className="input" name="floor" maxLength={20} /></label>
        <label className="field">{t("Puerta", "Door")}<input className="input" name="door" maxLength={20} /></label>
        <label className="field">{t("Cómo llegó", "Source")}<input className="input" name="source" maxLength={60} placeholder={t("Ej.: recomendación, buzoneo, web", "E.g.: referral, leaflet, website")} /></label>
        <label className="field">{t("Notas", "Notes")}<input className="input" name="notes" maxLength={1000} placeholder={t("Ej.: quiere vender antes del verano", "E.g.: wants to sell before summer")} /></label>
      </div>
      <p className="muted t-13" style={{ margin: 0 }}>{t("Base legal: lo ha pedido él (medidas precontractuales). Creamos el contacto, el inmueble en captación y su informe con los datos oficiales.", "Legal basis: they asked (pre-contractual). We create the contact, the property in acquisition and its official-data report.")}</p>
      <div><Submit pending={t("Guardando…", "Saving…")}>{t("Dar de alta y preparar la propuesta", "Add and prepare the proposal")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

/** Propuesta al propietario: precio, honorarios, plan y nota. Devuelve el enlace y el mensaje para enviarlo. */
export function ProposalForm({ assetId, plan, fee, rental }: { assetId: string; plan: string[]; fee: string | null; rental: boolean }) {
  const t = useT();
  const [s, action] = useActionState(proposalAction, {});
  return (
    <form action={action} className="stack" style={{ gap: 12 }}>
      <input type="hidden" name="asset_id" value={assetId} />
      <div className="form-grid">
        <label className="field">{rental ? t("Renta que propones (€/mes)", "Proposed rent (€/month)") : t("Precio que propones (€)", "Proposed price (€)")}<input className="input" name="price" inputMode="numeric" /></label>
        <label className="field">{t("Por qué ese precio", "Why that price")}<input className="input" name="price_note" maxLength={600} placeholder={t("Ej.: 3 ventas parecidas en la calle este año", "E.g.: 3 similar sales on the street this year")} /></label>
        <label className="field" style={{ gridColumn: "1 / -1" }}>{t("Honorarios", "Fees")}<input className="input" name="fee" maxLength={600} defaultValue={fee ?? ""} placeholder={rental ? t("Ej.: una mensualidad + IVA, solo si se alquila", "E.g.: one month's rent + VAT, only if let") : t("Ej.: 3 % + IVA, solo si se vende", "E.g.: 3% + VAT, only if sold")} /></label>
        <label className="field" style={{ gridColumn: "1 / -1" }}>{t("Cómo trabajaremos (un paso por línea)", "How we'll work (one step per line)")}<textarea className="input txt" name="plan" rows={6} defaultValue={plan.join("\n")} maxLength={2400} /></label>
        <label className="field" style={{ gridColumn: "1 / -1" }}>{t("Nota personal (opcional)", "Personal note (optional)")}<input className="input" name="note" maxLength={1000} placeholder={t("Ej.: Gracias por recibirnos el martes.", "E.g.: Thanks for having us on Tuesday.")} /></label>
      </div>
      <div><Submit pending={t("Preparando…", "Preparing…")}>{t("Crear el enlace de la propuesta", "Create the proposal link")}</Submit></div>
      <Msg s={s} />
      {typeof s.data?.link === "string" && (<>
        <CopyField value={s.data.link} />
        {typeof s.data.text === "string" && <CopyField value={s.data.text} multiline />}
        {typeof s.data.email === "string" && <a className="btn ghost" href={`mailto:${s.data.email}?subject=${encodeURIComponent(t("Propuesta para tu inmueble", "Proposal for your property"))}&body=${encodeURIComponent(String(s.data.text ?? ""))}`}>{t("Abrir en tu correo", "Open in your email")}</a>}
      </>)}
    </form>
  );
}

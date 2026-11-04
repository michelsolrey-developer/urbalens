"use client";
import { useActionState, useState } from "react";
import { powerStatusAction, prepareProcedureAction, procedureStatusAction, requestPowerAction, saveLegalAction } from "@/app/panel/representation-actions";
import { lcFirst, REGISTRIES, SCOPES, type Registry, type Scope } from "@/lib/agency/representation-core";
import { Msg, Submit } from "./Forms";
import { CopyField } from "./CopyField";
import Link from "@/i18n/Link";
import { useLang, useT } from "@/i18n/client";
import { locale } from "@/i18n/core";
import { tr } from "@/i18n/dict";

type PowerView = { id: string; status: string; scopes: Scope[]; registries: Registry[]; expires_at: string | null; declared_at: string | null; verified_at: string | null; link: string; message: string; email: string | null; phone: string | null; evidenceUrl: string | null };
type ProcView = { id: string; kind: Scope; status: string; entry_number: string | null; submitted_at: string | null; notes: string | null };
type DataCard = { owner: string | null; ownerDoc: string | null; ownerAddress: string | null; address: string; rc: string | null; legalName: string | null; taxId: string | null };

const PSTATUS: Record<string, [string, string, string]> = { pendiente: ["warn", "Esperando al propietario", "Waiting for the owner"], declarado: ["warn", "Pendiente de verificar", "Awaiting verification"], verificado: ["ok", "Verificado", "Verified"], rechazado: ["no", "Rechazado", "Rejected"], revocado: ["no", "Revocado", "Revoked"] };
const TSTATUS: Record<string, [string, string, string]> = { preparado: ["warn", "Preparado", "Prepared"], presentado: ["warn", "Presentado", "Filed"], recibido: ["ok", "Recibido", "Received"], rechazado: ["no", "Rechazado", "Rejected"] };

export function RequestPowerForm({ assetId, owners, missingLegal }: { assetId: string; owners: { id: string; name: string }[]; missingLegal: boolean }) {
  const t = useT();
  const lang = useLang();
  const [s, action] = useActionState(requestPowerAction, {});
  if (missingLegal) return <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t("Para pedir autorizaciones, completa la razón social y el NIF de la agencia en", "To request authorisations, fill in the agency's legal name and tax ID in")} <Link href="/panel/ajustes#legal">{t("Marca e integración", "Brand and integration")}</Link>.</p>;
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      <input type="hidden" name="asset_id" value={assetId} />
      <fieldset className="crm-roles"><legend>{t("Trámites que hará la agencia en nombre del propietario", "Procedures the agency will carry out on the owner's behalf")}</legend>
        {(Object.keys(SCOPES) as Scope[]).map((k) => <label key={k}><input type="checkbox" name="scopes" value={k} defaultChecked /> {tr(SCOPES[k].label, lang)} <span className="muted" style={{ fontSize: 12 }}>({tr(SCOPES[k].organism, lang)})</span></label>)}
      </fieldset>
      {owners.length > 0 ? (
        <label className="field">{t("Propietario", "Owner")}<select className="input" name="contact_id">{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      ) : <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Vincula al propietario en «Contactos del inmueble» para rellenar el mensaje con sus datos.", "Link the owner in «Property contacts» to fill in the message with their details.")}</p>}
      <div><Submit pending={t("Preparando…", "Preparing…")}>{t("Pedir autorización al propietario", "Request authorisation from the owner")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function PowerCard({ p }: { p: PowerView }) {
  const t = useT();
  const lang = useLang();
  const [s, action] = useActionState(powerStatusAction, {});
  const [text, setText] = useState(p.message);
  const [cls, es, en] = PSTATUS[p.status] ?? ["", p.status, p.status];
  const label = t(es, en);
  const wa = `https://wa.me/${(() => { const d = (p.phone ?? "").replace(/[^\d]/g, ""); return d.length === 9 ? `34${d}` : d; })()}?text=${encodeURIComponent(text)}`;
  const mail = `mailto:${encodeURIComponent(p.email ?? "")}?subject=${encodeURIComponent("Autorización para pedir tus documentos")}&body=${encodeURIComponent(text)}`;
  return (
    <div className="rp-power">
      <div className="auto-head"><b>{t("Autorización del propietario", "Owner's authorisation")}</b><span className={`chip ${cls}`}><i />{label}</span></div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Trámites", "Procedures")}: {p.scopes.map((x) => lcFirst(tr(SCOPES[x].label, lang))).join(", ")}.{p.registries.length ? ` ${t("Otorgada en", "Granted in")}: ${p.registries.map((r) => (r === "documento" ? t("autorización firmada", "signed authorisation") : REGISTRIES[r].label.split(" (")[0])).join(", ")}.` : ""}{p.expires_at ? ` ${t("Caduca el", "Expires on")} ${p.expires_at}.` : ""}</p>
      {p.status === "pendiente" && (
        <>
          <textarea className="input txt" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="auto-actions"><a className="btn acc" href={mail}>{t("Enviar por correo", "Send by email")}</a><a className="btn ghost" href={wa} target="_blank" rel="noreferrer">{t("Enviar por WhatsApp", "Send by WhatsApp")}</a></div>
          <CopyField value={p.link} label={t("Copiar enlace", "Copy link")} />
        </>
      )}
      {p.evidenceUrl && <p style={{ margin: 0, fontSize: 13.5 }}><a href={p.evidenceUrl} target="_blank" rel="noreferrer">{t("Ver el justificante que ha subido el propietario", "See the proof the owner uploaded")}</a></p>}
      {(p.status === "pendiente" || p.status === "declarado") && (
        <form action={action} className="rp-verify">
          <input type="hidden" name="id" value={p.id} />
          <label className="crm-check"><input type="checkbox" name="checked" /> {t("He comprobado el apoderamiento en el registro (al entrar como representante en la sede) o el documento firmado.", "I have checked the power of attorney in the registry (by logging in as representative on the e-office) or the signed document.")}</label>
          <label className="field">{t("Caducidad del poder (si la tiene)", "Power of attorney expiry (if any)")}<input className="input" type="date" name="expires_at" defaultValue={p.expires_at ?? ""} /></label>
          <div className="auto-actions">
            <button className="btn acc" type="submit" name="status" value="verificado">{t("Verificar autorización", "Verify authorisation")}</button>
            <button className="btn ghost" type="submit" name="status" value="rechazado">{t("No consta", "Not found")}</button>
          </div>
        </form>
      )}
      {p.status === "verificado" && <form action={action}><input type="hidden" name="id" value={p.id} /><button className="as-link" type="submit" name="status" value="revocado" style={{ padding: 0 }}>{t("Marcar como revocada", "Mark as revoked")}</button></form>}
      <Msg s={s} />
    </div>
  );
}

function ProcedureRow({ assetId, kind, t: proc, covered, card }: { assetId: string; kind: Scope; t: ProcView | null; covered: boolean; card: DataCard }) {
  const t = useT();
  const lang = useLang();
  const [s, action] = useActionState(procedureStatusAction, {});
  const sc = SCOPES[kind];
  const [cls, es, en] = proc ? TSTATUS[proc.status] ?? ["", proc.status, proc.status] : ["", covered ? "Listo para preparar" : "Sin autorización", covered ? "Ready to prepare" : "No authorisation"];
  const label = t(es, en);
  const done = proc?.status === "recibido";
  return (
    <li className="rp-proc">
      <div className="auto-head"><div><b>{tr(sc.label, lang)}</b><div className="muted" style={{ fontSize: 12.5 }}>{tr(sc.organism, lang)}</div></div><span className={`chip ${cls}`}><i />{label}</span></div>
      {!proc || proc.status === "rechazado" || done ? (
        covered && !done ? <form action={prepareProcedureAction}><input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="kind" value={kind} /><button className="btn ghost" type="submit">{t("Preparar trámite", "Prepare procedure")}</button></form> : null
      ) : (
        <>
          <dl className="rp-card">
            <dt>{t("Interesado", "Data subject")}</dt><dd>{card.owner ?? t("[falta el propietario]", "[owner missing]")}{card.ownerDoc ? ` · ${card.ownerDoc}` : t(" · [falta DNI/NIE]", " · [ID number missing]")}</dd>
            <dt>{t("Domicilio", "Address")}</dt><dd>{card.ownerAddress ?? t("[falta el domicilio]", "[address missing]")}</dd>
            <dt>{t("Inmueble", "Property")}</dt><dd>{card.address}{card.rc ? ` · ${t("Ref. catastral", "Cadastral ref.")} ${card.rc}` : ""}</dd>
            <dt>{t("Representante", "Representative")}</dt><dd>{card.legalName} · NIF {card.taxId}</dd>
          </dl>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Entra en la sede con el certificado digital de la agencia, como representante, y usa estos datos. Al terminar, anota el número de registro.", "Log in to the e-office with the agency's digital certificate, as representative, and use these details. When done, note the registration number.")}</p>
          <div className="auto-actions"><a className="btn acc" href={sc.sede} target="_blank" rel="noreferrer">{t("Abrir", "Open")} {tr(sc.sedeLabel, lang)}</a></div>
          <form action={action} className="rp-verify">
            <input type="hidden" name="id" value={proc.id} /><input type="hidden" name="asset_id" value={assetId} />
            {proc.status === "preparado" && <label className="field">{t("Número de registro de entrada", "Entry registration number")}<input className="input" name="entry_number" placeholder={t("Opcional", "Optional")} /></label>}
            {proc.status === "presentado" && <p style={{ margin: 0, fontSize: 13 }}>{t("Presentado el", "Filed on")} {proc.submitted_at ? new Date(proc.submitted_at).toLocaleDateString(locale(lang)) : "—"}{proc.entry_number ? ` · ${t("registro", "registration")} ${proc.entry_number}` : ""}. {t("Cuando llegue la respuesta, súbela en «Documentos».", "When the reply arrives, upload it under «Documents».")}</p>}
            <div className="auto-actions">
              {proc.status === "preparado" && <button className="btn acc" type="submit" name="status" value="presentado">{t("Marcar como presentado", "Mark as filed")}</button>}
              {proc.status === "presentado" && <button className="btn acc" type="submit" name="status" value="recibido">{t("Marcar como recibido", "Mark as received")}</button>}
              <button className="btn ghost" type="submit" name="status" value="rechazado">{t("Rechazado", "Rejected")}</button>
            </div>
          </form>
        </>
      )}
      <Msg s={s} />
    </li>
  );
}

export function ProcedureList({ assetId, procedures, covered, card }: { assetId: string; procedures: ProcView[]; covered: Record<Scope, boolean>; card: DataCard }) {
  return (
    <ul className="rp-list">{(Object.keys(SCOPES) as Scope[]).map((k) => <ProcedureRow key={k} assetId={assetId} kind={k} t={procedures.find((p) => p.kind === k) ?? null} covered={covered[k]} card={card} />)}</ul>
  );
}

/** Razón social y NIF de la agencia (Ajustes): los necesita el propietario para apoderaros. */
export function LegalForm({ legalName, taxId }: { legalName: string | null; taxId: string | null }) {
  const t = useT();
  const [s, action] = useActionState(saveLegalAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }} id="legal">
      <h2 style={{ margin: 0 }}>{t("Datos legales", "Legal details")}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t("Figuran como representante cuando el propietario os autoriza en Represent@ o en el REA. Los trámites los hacéis con el certificado digital de la agencia; Urbalens no lo guarda.", "These appear as representative when the owner authorises you in Represent@ or the REA. You carry out the procedures with the agency's digital certificate; Urbalens doesn't store it.")}</p>
      <div className="form-grid">
        <label className="field">{t("Razón social", "Legal name")}<input className="input" name="legal_name" defaultValue={legalName ?? ""} placeholder="Finques Gràcia, S.L." required /></label>
        <label className="field">NIF<input className="input" name="tax_id" defaultValue={taxId ?? ""} placeholder="B12345678" required /></label>
      </div>
      <div><Submit pending={t("Guardando…", "Saving…")}>{t("Guardar datos legales", "Save legal details")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

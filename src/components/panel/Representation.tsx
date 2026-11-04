"use client";
import { useActionState, useState } from "react";
import { powerStatusAction, prepareProcedureAction, procedureStatusAction, requestPowerAction, saveLegalAction } from "@/app/panel/representation-actions";
import { lcFirst, REGISTRIES, SCOPES, type Registry, type Scope } from "@/lib/agency/representation-core";
import { Msg, Submit } from "./Forms";
import { CopyField } from "./CopyField";

type PowerView = { id: string; status: string; scopes: Scope[]; registries: Registry[]; expires_at: string | null; declared_at: string | null; verified_at: string | null; link: string; message: string; email: string | null; phone: string | null; evidenceUrl: string | null };
type ProcView = { id: string; kind: Scope; status: string; entry_number: string | null; submitted_at: string | null; notes: string | null };
type DataCard = { owner: string | null; ownerDoc: string | null; ownerAddress: string | null; address: string; rc: string | null; legalName: string | null; taxId: string | null };

const PSTATUS: Record<string, [string, string]> = { pendiente: ["warn", "Esperando al propietario"], declarado: ["warn", "Pendiente de verificar"], verificado: ["ok", "Verificado"], rechazado: ["no", "Rechazado"], revocado: ["no", "Revocado"] };
const TSTATUS: Record<string, [string, string]> = { preparado: ["warn", "Preparado"], presentado: ["warn", "Presentado"], recibido: ["ok", "Recibido"], rechazado: ["no", "Rechazado"] };

export function RequestPowerForm({ assetId, owners, missingLegal }: { assetId: string; owners: { id: string; name: string }[]; missingLegal: boolean }) {
  const [s, action] = useActionState(requestPowerAction, {});
  if (missingLegal) return <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Para pedir autorizaciones, completa la razón social y el NIF de la agencia en <a href="/panel/ajustes#legal">Marca e integración</a>.</p>;
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      <input type="hidden" name="asset_id" value={assetId} />
      <fieldset className="crm-roles"><legend>Trámites que hará la agencia en nombre del propietario</legend>
        {(Object.keys(SCOPES) as Scope[]).map((k) => <label key={k}><input type="checkbox" name="scopes" value={k} defaultChecked /> {SCOPES[k].label} <span className="muted" style={{ fontSize: 12 }}>({SCOPES[k].organism})</span></label>)}
      </fieldset>
      {owners.length > 0 ? (
        <label className="field">Propietario<select className="input" name="contact_id">{owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
      ) : <p className="muted" style={{ margin: 0, fontSize: 13 }}>Vincula al propietario en «Contactos del inmueble» para rellenar el mensaje con sus datos.</p>}
      <div><Submit pending="Preparando…">Pedir autorización al propietario</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function PowerCard({ p }: { p: PowerView }) {
  const [s, action] = useActionState(powerStatusAction, {});
  const [text, setText] = useState(p.message);
  const [cls, label] = PSTATUS[p.status] ?? ["", p.status];
  const wa = `https://wa.me/${(() => { const d = (p.phone ?? "").replace(/[^\d]/g, ""); return d.length === 9 ? `34${d}` : d; })()}?text=${encodeURIComponent(text)}`;
  const mail = `mailto:${encodeURIComponent(p.email ?? "")}?subject=${encodeURIComponent("Autorización para pedir tus documentos")}&body=${encodeURIComponent(text)}`;
  return (
    <div className="rp-power">
      <div className="auto-head"><b>Autorización del propietario</b><span className={`chip ${cls}`}><i />{label}</span></div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Trámites: {p.scopes.map((x) => lcFirst(SCOPES[x].label)).join(", ")}.{p.registries.length ? ` Otorgada en: ${p.registries.map((r) => (r === "documento" ? "autorización firmada" : REGISTRIES[r].label.split(" (")[0])).join(", ")}.` : ""}{p.expires_at ? ` Caduca el ${p.expires_at}.` : ""}</p>
      {p.status === "pendiente" && (
        <>
          <textarea className="input txt" rows={8} value={text} onChange={(e) => setText(e.target.value)} />
          <div className="auto-actions"><a className="btn acc" href={mail}>Enviar por correo</a><a className="btn ghost" href={wa} target="_blank" rel="noreferrer">Enviar por WhatsApp</a></div>
          <CopyField value={p.link} label="Copiar enlace" />
        </>
      )}
      {p.evidenceUrl && <p style={{ margin: 0, fontSize: 13.5 }}><a href={p.evidenceUrl} target="_blank" rel="noreferrer">Ver el justificante que ha subido el propietario</a></p>}
      {(p.status === "pendiente" || p.status === "declarado") && (
        <form action={action} className="rp-verify">
          <input type="hidden" name="id" value={p.id} />
          <label className="crm-check"><input type="checkbox" name="checked" /> He comprobado el apoderamiento en el registro (al entrar como representante en la sede) o el documento firmado.</label>
          <label className="field">Caducidad del poder (si la tiene)<input className="input" type="date" name="expires_at" defaultValue={p.expires_at ?? ""} /></label>
          <div className="auto-actions">
            <button className="btn acc" type="submit" name="status" value="verificado">Verificar autorización</button>
            <button className="btn ghost" type="submit" name="status" value="rechazado">No consta</button>
          </div>
        </form>
      )}
      {p.status === "verificado" && <form action={action}><input type="hidden" name="id" value={p.id} /><button className="as-link" type="submit" name="status" value="revocado" style={{ padding: 0 }}>Marcar como revocada</button></form>}
      <Msg s={s} />
    </div>
  );
}

function ProcedureRow({ assetId, kind, t, covered, card }: { assetId: string; kind: Scope; t: ProcView | null; covered: boolean; card: DataCard }) {
  const [s, action] = useActionState(procedureStatusAction, {});
  const sc = SCOPES[kind];
  const [cls, label] = t ? TSTATUS[t.status] ?? ["", t.status] : ["", covered ? "Listo para preparar" : "Sin autorización"];
  const done = t?.status === "recibido";
  return (
    <li className="rp-proc">
      <div className="auto-head"><div><b>{sc.label}</b><div className="muted" style={{ fontSize: 12.5 }}>{sc.organism}</div></div><span className={`chip ${cls}`}><i />{label}</span></div>
      {!t || t.status === "rechazado" || done ? (
        covered && !done ? <form action={prepareProcedureAction}><input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="kind" value={kind} /><button className="btn ghost" type="submit">Preparar trámite</button></form> : null
      ) : (
        <>
          <dl className="rp-card">
            <dt>Interesado</dt><dd>{card.owner ?? "[falta el propietario]"}{card.ownerDoc ? ` · ${card.ownerDoc}` : " · [falta DNI/NIE]"}</dd>
            <dt>Domicilio</dt><dd>{card.ownerAddress ?? "[falta el domicilio]"}</dd>
            <dt>Inmueble</dt><dd>{card.address}{card.rc ? ` · Ref. catastral ${card.rc}` : ""}</dd>
            <dt>Representante</dt><dd>{card.legalName} · NIF {card.taxId}</dd>
          </dl>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Entra en la sede con el certificado digital de la agencia, como representante, y usa estos datos. Al terminar, anota el número de registro.</p>
          <div className="auto-actions"><a className="btn acc" href={sc.sede} target="_blank" rel="noreferrer">Abrir {sc.sedeLabel}</a></div>
          <form action={action} className="rp-verify">
            <input type="hidden" name="id" value={t.id} /><input type="hidden" name="asset_id" value={assetId} />
            {t.status === "preparado" && <label className="field">Número de registro de entrada<input className="input" name="entry_number" placeholder="Opcional" /></label>}
            {t.status === "presentado" && <p style={{ margin: 0, fontSize: 13 }}>Presentado el {t.submitted_at ? new Date(t.submitted_at).toLocaleDateString("es-ES") : "—"}{t.entry_number ? ` · registro ${t.entry_number}` : ""}. Cuando llegue la respuesta, súbela en «Documentos».</p>}
            <div className="auto-actions">
              {t.status === "preparado" && <button className="btn acc" type="submit" name="status" value="presentado">Marcar como presentado</button>}
              {t.status === "presentado" && <button className="btn acc" type="submit" name="status" value="recibido">Marcar como recibido</button>}
              <button className="btn ghost" type="submit" name="status" value="rechazado">Rechazado</button>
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
  const [s, action] = useActionState(saveLegalAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }} id="legal">
      <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Datos legales</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Figuran como representante cuando el propietario os autoriza en Represent@ o en el REA. Los trámites los hacéis con el certificado digital de la agencia; Urbalens no lo guarda.</p>
      <div className="form-grid">
        <label className="field">Razón social<input className="input" name="legal_name" defaultValue={legalName ?? ""} placeholder="Finques Gràcia, S.L." required /></label>
        <label className="field">NIF<input className="input" name="tax_id" defaultValue={taxId ?? ""} placeholder="B12345678" required /></label>
      </div>
      <div><Submit pending="Guardando…">Guardar datos legales</Submit></div>
      <Msg s={s} />
    </form>
  );
}

"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/i18n/client";
import { assignClientAction, clientReportAction, createClientAction, draftClientReportAction, sendPortalAction, updateClientAction } from "@/app/panel/client-actions";
import type { ActionState } from "@/app/panel/actions";
import type { Client } from "@/lib/agency/clients";
import { Modal } from "./Modal";
import { Msg } from "./Forms";

export type ContactOpt = { id: string; full_name: string; email: string | null; phone: string | null };
export type ClientOpt = { id: string; name: string };
export type FreeItem = { id: string; label: string; sub: string };

function useDone(s: ActionState, onDone: (m?: string) => void) {
  const seen = useRef<ActionState | null>(null);
  useEffect(() => { if (s.ok && seen.current !== s) { seen.current = s; onDone(s.message); } }, [s, onDone]);
}
function Flash({ text }: { text: string | null }) {
  return text ? <p className="ok-msg ed-flash" role="status">{text}</p> : null;
}

/* ------------------------------ Formulario común ------------------------------ */

function ClientFields({ c, contacts }: { c?: Client; contacts: ContactOpt[] }) {
  const t = useT();
  const [kind, setKind] = useState<"persona" | "sociedad">(c?.kind ?? "sociedad");
  const [contact, setContact] = useState(c?.contact_id ?? "");
  const [email, setEmail] = useState(c?.email ?? "");
  const [fee, setFee] = useState<string>(c?.fee_type ?? "pct");
  const pick = (id: string) => { setContact(id); const k = contacts.find((x) => x.id === id); if (k?.email && !email) setEmail(k.email); };
  return <>
    <input type="hidden" name="kind" value={kind} />
    <div className="cl-seg" role="group" aria-label={t("Tipo de cliente", "Client type")}>
      <button type="button" aria-pressed={kind === "sociedad"} onClick={() => setKind("sociedad")}>{t("Sociedad", "Company")}</button>
      <button type="button" aria-pressed={kind === "persona"} onClick={() => setKind("persona")}>{t("Persona", "Person")}</button>
    </div>
    <div className="form-grid">
      <label className="field">{kind === "sociedad" ? t("Razón social", "Company name") : t("Nombre y apellidos", "Full name")}
        <input className="input" name="name" defaultValue={c?.name ?? ""} required minLength={2} maxLength={200} autoComplete="off" placeholder={kind === "sociedad" ? "Inversiones Verdi SL" : "Marc Ribas Puig"} /></label>
      <label className="field"><span>{kind === "sociedad" ? "CIF" : t("NIF o NIE", "ID number")} <span className="muted t-13">{t("(opcional)", "(optional)")}</span></span>
        <input className="input" name="tax_id" defaultValue={c?.tax_id ?? ""} maxLength={20} autoComplete="off" spellCheck={false} placeholder={kind === "sociedad" ? "B65432109" : "12345678Z"} /></label>
    </div>
    <fieldset className="ed-fs"><legend>{t("Persona de contacto", "Contact person")}</legend>
      <div className="form-grid">
        <label className="field">{t("Contacto", "Contact")}
          <select className="input" name="contact_id" value={contact} onChange={(e) => pick(e.target.value)}>
            <option value="">{kind === "persona" ? t("El mismo cliente", "The client") : t("Sin contacto", "No contact")}</option>
            {contacts.map((k) => <option key={k.id} value={k.id}>{k.full_name}{k.email ? ` · ${k.email}` : ""}</option>)}
          </select></label>
        <label className="field">{t("Correo para informes", "Email for reports")}<input className="input" name="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={200} autoComplete="off" /></label>
        <label className="field">{t("Teléfono", "Phone")}<input className="input" name="phone" type="tel" defaultValue={c?.phone ?? ""} maxLength={40} inputMode="tel" autoComplete="off" /></label>
      </div>
    </fieldset>
    <fieldset className="ed-fs"><legend>{t("Honorarios de gestión", "Management fee")}</legend>
      <div className="form-grid">
        <label className="field">{t("Tipo", "Type")}
          <select className="input" name="fee_type" value={fee} onChange={(e) => setFee(e.target.value)}>
            <option value="pct">{t("% de lo cobrado", "% of rent collected")}</option>
            <option value="fija">{t("Cuota fija al mes por unidad alquilada", "Fixed monthly fee per let unit")}</option>
            <option value="ninguno">{t("Sin honorarios de gestión", "No management fee")}</option>
          </select></label>
        {fee !== "ninguno" && <label className="field">{t("Valor", "Amount")}
          <span className="ed-in"><input className="input" name="fee_value" defaultValue={c?.fee_value != null ? String(c.fee_value).replace(".", ",") : ""} inputMode="decimal" required maxLength={10} />{fee === "pct" ? t("% + IVA", "% + VAT") : t("€ + IVA", "€ + VAT")}</span></label>}
      </div>
    </fieldset>
  </>;
}

/* ------------------------------ Nuevo cliente ------------------------------ */

export function NewClientButton({ contacts, free = [], buildings = [], assetId, buildingId, back, primary = true, asLink = false }: {
  contacts: ContactOpt[]; free?: FreeItem[]; buildings?: { id: string; label: string }[]; assetId?: string; buildingId?: string; back?: string; primary?: boolean; asLink?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const router = useRouter();
  return <>
    <button type="button" className={asLink ? "as-link t-14 cl-new-link" : `btn ${primary ? "acc" : "ghost"}`} onClick={() => setOpen(true)}>{asLink ? t("+ Nuevo cliente", "+ New client") : t("Nuevo cliente", "New client")}</button>
    {open && <NewClient contacts={contacts} free={free} buildings={buildings} assetId={assetId} buildingId={buildingId} back={back} onClose={(m) => { setOpen(false); if (m) { setFlash(m); router.refresh(); } }} />}
    {asLink && <Flash text={flash} />}
  </>;
}

function NewClient({ contacts, free, buildings, assetId, buildingId, back, onClose }: { contacts: ContactOpt[]; free: FreeItem[]; buildings: { id: string; label: string }[]; assetId?: string; buildingId?: string; back?: string; onClose: (m?: string) => void }) {
  const t = useT();
  const [s, action, saving] = useActionState(createClientAction, {});
  const [picked, setPicked] = useState<Set<string>>(new Set());
  useDone(s, onClose);
  const pickList = [...buildings.map((b) => ({ id: `b:${b.id}`, label: b.label, sub: t("Edificio entero", "Whole building") })), ...free.map((f) => ({ ...f, id: `a:${f.id}` }))];
  const all = pickList.length > 0 && picked.size === pickList.length;
  return (
    <Modal open onClose={() => onClose()} size="lg" title={t("Nuevo cliente", "New client")}
      description={t("La persona o sociedad propietaria. Sus inmuebles, su informe mensual, su portal y sus honorarios van juntos.", "The owner, a person or a company. Their properties, monthly report, portal and fees go together.")}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="cl-new-f" className="btn acc" disabled={saving}>{saving ? t("Creando…", "Creating…") : assetId || buildingId ? t("Crear y asignar", "Create and assign") : t("Crear cliente", "Create client")}</button>
      </>}>
      <form id="cl-new-f" action={action} className="stack" style={{ gap: 16 }}>
        {back && <input type="hidden" name="back" value={back} />}
        {assetId && <input type="hidden" name="asset_id" value={assetId} />}
        {buildingId && <input type="hidden" name="building_id" value={buildingId} />}
        <ClientFields contacts={contacts} />
        {pickList.length > 0 && (
          <fieldset className="ed-pick cl-pick">
            <legend>{t("Sin cliente todavía", "No client yet")} <button type="button" className="as-link t-13" onClick={() => setPicked(all ? new Set() : new Set(pickList.map((x) => x.id)))}>{all ? t("Quitar todos", "Clear all") : t("Marcar todos", "Select all")}</button></legend>
            <ul>{pickList.map((x) => (
              <li key={x.id}><label>
                <input type="checkbox" name={x.id.startsWith("b:") ? "building_id" : "asset_id"} value={x.id.slice(2)} checked={picked.has(x.id)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(x.id); else n.delete(x.id); setPicked(n); }} />
                <span className="ed-u">{x.label}</span><span className="ed-m">{x.sub}</span>
              </label></li>
            ))}</ul>
          </fieldset>
        )}
        {!assetId && !buildingId && <p className="muted t-13" style={{ margin: 0 }}>{t("También puedes asignar el cliente desde la ficha de cada inmueble o edificio: en un edificio, todas sus unidades pasan al cliente.", "You can also assign the client from each property or building page: in a building, every unit goes to the client.")}</p>}
        <Msg s={s} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Editar ------------------------------ */

export function EditClientButton({ c, contacts }: { c: Client; contacts: ContactOpt[] }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const router = useRouter();
  return <>
    <button type="button" className="btn ghost" onClick={() => setOpen(true)}>{t("Editar datos", "Edit details")}</button>
    {open && <EditClient c={c} contacts={contacts} onClose={(m) => { setOpen(false); if (m) { setFlash(m); router.refresh(); } }} />}
    <Flash text={flash} />
  </>;
}

function EditClient({ c, contacts, onClose }: { c: Client; contacts: ContactOpt[]; onClose: (m?: string) => void }) {
  const t = useT();
  const [s, action, saving] = useActionState(updateClientAction, {});
  useDone(s, onClose);
  return (
    <Modal open onClose={() => onClose()} size="lg" title={t("Datos del cliente", "Client details")}
      description={t("Los honorarios se usan para calcular la cifra del mes y el informe.", "The fee is used for the monthly figure and the report.")}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="cl-edit-f" className="btn acc" disabled={saving}>{saving ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
      </>}>
      <form id="cl-edit-f" action={action} className="stack" style={{ gap: 16 }}>
        <input type="hidden" name="client_id" value={c.id} />
        <ClientFields c={c} contacts={contacts} />
        <label className="field">{t("Notas", "Notes")}<textarea className="input" name="notes" rows={3} defaultValue={c.notes ?? ""} maxLength={2000} placeholder={t("Cómo prefiere que le contactemos, cuenta para las transferencias…", "How they like to be contacted, transfer account…")} /></label>
        <Msg s={s} />
      </form>
    </Modal>
  );
}

/* ------------------------------ Asignar ------------------------------ */

export function AssignClient({ assetId, buildingId, current, options, contacts, back }: { assetId?: string; buildingId?: string; current: string | null; options: ClientOpt[]; contacts: ContactOpt[]; back: string }) {
  const t = useT();
  const [s, action, saving] = useActionState(assignClientAction, {});
  const [value, setValue] = useState(current ?? "");
  return (
    <div className="stack" style={{ gap: 8 }}>
      <form action={action} className="ed-assign">
        {assetId && <input type="hidden" name="asset_id" value={assetId} />}
        {buildingId && <input type="hidden" name="building_id" value={buildingId} />}
        <label className="field">{t("Cliente", "Client")}
          <select className="input" name="client_id" value={value} onChange={(e) => setValue(e.target.value)}>
            <option value="">{t("Sin cliente", "No client")}</option>
            {options.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </label>
        <button type="submit" className="btn ghost" disabled={saving || value === (current ?? "")}>{saving ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
        <Msg s={s} />
      </form>
      <p className="muted t-13 cl-hint">{buildingId ? t("Todas las unidades sin cliente (o del cliente anterior) pasan al nuevo. Su informe, su portal y sus honorarios van con él.", "Every unit without a client (or with the previous one) moves to the new client. Report, portal and fees go with it.") : t("Su informe mensual, su portal y sus honorarios van con este cliente.", "Its monthly report, portal and fees go with this client.")}{" "}
        <NewClientButton contacts={contacts} assetId={assetId} buildingId={buildingId} back={back} asLink /></p>
    </div>
  );
}

/* ------------------------------ Portal ------------------------------ */

export function SendPortalButton({ clientId, primary = true }: { clientId: string; primary?: boolean }) {
  const t = useT();
  const [s, action, pending] = useActionState(sendPortalAction, {});
  const link = typeof s.data?.link === "string" ? s.data.link : null;
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="cl-portal">
      <input type="hidden" name="client_id" value={clientId} />
      <button type="submit" className={`btn ${primary ? "acc" : "ghost"}`} disabled={pending}>{pending ? t("Enviando…", "Sending…") : t("Enviar el portal", "Send the portal")}</button>
      {s.error && <p className="error" role="alert">{s.error}</p>}
      {s.ok && <p className="ok-msg" role="status">{s.message}{link && <> <button type="button" className="as-link" onClick={() => { navigator.clipboard?.writeText(link).then(() => setCopied(true)).catch(() => {}); }}>{copied ? t("Copiado", "Copied") : t("Copiar el enlace", "Copy the link")}</button></>}</p>}
    </form>
  );
}

/* ------------------------------ Informe mensual ------------------------------ */

export function DraftReportButton({ clientId, period, label, primary = false }: { clientId: string; period: string; label: string; primary?: boolean }) {
  const t = useT();
  const [s, action, pending] = useActionState(draftClientReportAction, {});
  return (
    <form action={action} className="cl-draft">
      <input type="hidden" name="client_id" value={clientId} />
      <input type="hidden" name="period" value={period} />
      <button type="submit" className={`btn sm ${primary ? "acc" : "ghost"}`} disabled={pending}>{pending ? t("Preparando…", "Preparing…") : label}</button>
      {s.error && <p className="error" role="alert">{s.error}</p>}
    </form>
  );
}

export function ReviewReportButton({ id, clientId, month, draft, email }: { id: string; clientId: string; month: string; draft: string; email: string | null }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const router = useRouter();
  return <>
    <button type="button" className="btn acc sm" onClick={() => setOpen(true)}>{t("Revisar y enviar", "Review and send")}</button>
    {open && <ReviewReport id={id} clientId={clientId} month={month} draft={draft} email={email} onClose={(m) => { setOpen(false); if (m) { setFlash(m); router.refresh(); } }} />}
    <Flash text={flash} />
  </>;
}

function ReviewReport({ id, clientId, month, draft, email, onClose }: { id: string; clientId: string; month: string; draft: string; email: string | null; onClose: (m?: string) => void }) {
  const t = useT();
  const [s, action, saving] = useActionState(clientReportAction, {});
  const manual = typeof s.data?.text === "string" ? s.data.text : null;
  const seen = useRef<ActionState | null>(null);
  // Si no había correo, el modal se queda abierto para copiar el texto.
  useEffect(() => { if (s.ok && !manual && seen.current !== s) { seen.current = s; onClose(s.message); } }, [s, manual, onClose]);
  return (
    <Modal open onClose={() => onClose(s.ok ? s.message : undefined)} size="lg" title={t(`Informe de ${month}`, `Report for ${month}`)}
      description={email ? t(`Lo recibirá ${email}, con el enlace a su portal. Las cifras salen de los cobros y las incidencias; el texto lo puedes cambiar.`, `${email} will receive it with a link to their portal. Figures come from payments and incidents; you can edit the text.`) : t("Este cliente no tiene correo: al enviarlo, te damos el texto para que lo mandes tú.", "This client has no email: when you send it, we give you the text to send yourself.")}
      footer={manual ? <button type="button" className="btn acc" onClick={() => onClose(s.message)}>{t("Hecho", "Done")}</button> : <>
        <button type="submit" form="cl-rep-f" name="intent" value="guardar" className="btn ghost" disabled={saving}>{t("Guardar borrador", "Save draft")}</button>
        <button type="submit" form="cl-rep-f" name="intent" value="enviar" className="btn acc" disabled={saving}>{saving ? t("Enviando…", "Sending…") : t("Aprobar y enviar", "Approve and send")}</button>
      </>}>
      {manual ? (
        <div className="stack" style={{ gap: 10 }}>
          <p className="ok-msg" role="status">{s.message}</p>
          <textarea className="input cl-rep-text" readOnly rows={14} value={manual} aria-label={t("Texto del informe", "Report text")} onFocus={(e) => e.currentTarget.select()} />
        </div>
      ) : (
        <form id="cl-rep-f" action={action} className="stack" style={{ gap: 12 }}>
          <input type="hidden" name="report_id" value={id} />
          <input type="hidden" name="client_id" value={clientId} />
          <label className="field">{t("Texto del informe", "Report text")}<textarea className="input cl-rep-text" name="draft" rows={16} defaultValue={draft} maxLength={8000} required /></label>
          <Msg s={s} />
        </form>
      )}
    </Modal>
  );
}

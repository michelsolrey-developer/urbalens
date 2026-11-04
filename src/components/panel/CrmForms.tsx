"use client";
import { useActionState, useState } from "react";
import { addActivityAction, createContactAction, createLeadAction, deleteContactAction, importContactsAction, linkContactAction, syncFeedAction, updateContactAction } from "@/app/panel/crm-actions";
import { Msg, Submit } from "./Forms";
import { useLang, useT } from "@/i18n/client";
import { locale } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { ProcessQueue } from "./ProcessQueue";

type ContactDefaults = { id?: string; full_name?: string; email?: string | null; phone?: string | null; id_doc?: string | null; address?: string | null; roles?: string[]; notes?: string | null; legal_basis?: string; marketing_consent?: boolean };
type Option = { id: string; label: string };

const ROLES_ALL: [string, string, string][] = [["propietario", "Propietario", "Owner"], ["comprador", "Comprador", "Buyer"], ["inquilino", "Inquilino", "Tenant"], ["avalista", "Avalista", "Guarantor"], ["administrador", "Administrador de fincas", "Property manager"], ["otro", "Otro", "Other"]];
const BASES_ALL: [string, string, string][] = [["precontractual", "Medidas precontractuales (lo ha pedido el interesado)", "Pre-contractual steps (requested by the data subject)"], ["contrato", "Ejecución de un contrato (encargo, arras, alquiler)", "Performance of a contract (mandate, deposit, lease)"], ["consentimiento", "Consentimiento expreso", "Explicit consent"], ["interes_legitimo", "Interés legítimo (cliente actual)", "Legitimate interest (existing client)"]];
const pick = (rows: [string, string, string][], en: boolean): [string, string][] => rows.map(([k, es, e]) => [k, en ? e : es]);

function ContactFields({ d = {}, full = true }: { d?: ContactDefaults; full?: boolean }) {
  const t = useT();
  const en = useLang() === "en";
  const ROLES = pick(ROLES_ALL, en), BASES = pick(BASES_ALL, en);
  return (
    <>
      <div className="form-grid">
        <label className="field">{t("Nombre y apellidos", "Full name")}<input className="input" name="full_name" required defaultValue={d.full_name ?? ""} /></label>
        <label className="field">Email<input className="input" name="email" type="email" defaultValue={d.email ?? ""} /></label>
        <label className="field">{t("Teléfono", "Phone")}<input className="input" name="phone" defaultValue={d.phone ?? ""} placeholder="600 000 000" /></label>
        {full && <label className="field">{t("DNI / NIE", "ID number (DNI / NIE)")}<input className="input" name="id_doc" defaultValue={d.id_doc ?? ""} placeholder={t("Solo si hará un contrato", "Only if they'll sign a contract")} /></label>}
      </div>
      {full && <label className="field">{t("Domicilio para notificaciones", "Address for notices")}<input className="input" name="address" defaultValue={d.address ?? ""} placeholder={t("Solo si hará un contrato", "Only if they'll sign a contract")} /></label>}
      {full && (
        <fieldset className="crm-roles"><legend>{t("Papel", "Role")}</legend>
          {ROLES.map(([k, n]) => <label key={k}><input type="checkbox" name="roles" value={k} defaultChecked={d.roles?.includes(k)} /> {n}</label>)}
        </fieldset>
      )}
      <label className="field">{t("Base legal del tratamiento", "Legal basis for processing")}
        <select className="input" name="legal_basis" defaultValue={d.legal_basis ?? "precontractual"}>{BASES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      </label>
      <label className="crm-check"><input type="checkbox" name="marketing_consent" defaultChecked={d.marketing_consent} /> {t("Acepta recibir comunicaciones comerciales (consentimiento expreso)", "Agrees to receive marketing communications (explicit consent)")}</label>
      {full && <label className="field">{t("Notas", "Notes")}<textarea className="input txt" name="notes" rows={3} defaultValue={d.notes ?? ""} /></label>}
    </>
  );
}

export function ContactForm({ defaults }: { defaults?: ContactDefaults }) {
  const t = useT();
  const lang = useLang();
  const editing = !!defaults?.id;
  const [s, action] = useActionState(editing ? updateContactAction : createContactAction, {});
  const [force, setForce] = useState(false);
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      {editing && <input type="hidden" name="id" value={defaults!.id} />}
      {force && <input type="hidden" name="force" value="1" />}
      <ContactFields d={defaults} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Submit pending={t("Guardando…", "Saving…")}>{editing ? t("Guardar contacto", "Save contact") : t("Crear contacto", "Create contact")}</Submit>
        {!editing && (s.error?.startsWith("Ya existe") || tr(s.error, lang).startsWith("A contact with")) && <button type="submit" className="btn ghost" onClick={() => setForce(true)}>{t("Es otra persona: crear igualmente", "It's a different person: create anyway")}</button>}
      </div>
      <Msg s={s} />
    </form>
  );
}

/** Vincular un contacto al inmueble: uno existente o uno nuevo. */
export function LinkContactForm({ assetId, contacts }: { assetId: string; contacts: Option[] }) {
  const t = useT();
  const ROLES = pick(ROLES_ALL, useLang() === "en");
  const [mode, setMode] = useState<"existente" | "nuevo">(contacts.length ? "existente" : "nuevo");
  const [s1, link] = useActionState(linkContactAction, {});
  const [s2, create] = useActionState(createContactAction, {});
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="auto-tabs" role="tablist">
        {contacts.length > 0 && <button type="button" role="tab" aria-selected={mode === "existente"} onClick={() => setMode("existente")}>{t("Contacto existente", "Existing contact")}</button>}
        <button type="button" role="tab" aria-selected={mode === "nuevo"} onClick={() => setMode("nuevo")}>{t("Contacto nuevo", "New contact")}</button>
      </div>
      {mode === "existente" ? (
        <form action={link} className="stack" style={{ gap: 10 }}>
          <input type="hidden" name="asset_id" value={assetId} />
          <div className="form-grid">
            <label className="field">{t("Contacto", "Contact")}<select className="input" name="contact_id" required>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
            <label className="field">{t("Papel", "Role")}<select className="input" name="role">{ROLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          </div>
          <div><Submit pending={t("Vinculando…", "Linking…")}>{t("Vincular", "Link")}</Submit></div>
          <Msg s={s1} />
        </form>
      ) : (
        <form action={create} className="stack" style={{ gap: 10 }}>
          <input type="hidden" name="asset_id" value={assetId} />
          <label className="field">{t("Papel", "Role")}<select className="input" name="role">{ROLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <ContactFields />
          <div><Submit pending={t("Creando…", "Creating…")}>{t("Crear y vincular", "Create and link")}</Submit></div>
          <Msg s={s2} />
        </form>
      )}
    </div>
  );
}

export function LeadForm({ contacts, assets }: { contacts: Option[]; assets: Option[] }) {
  const t = useT();
  const [s, action] = useActionState(createLeadAction, {});
  const [existing, setExisting] = useState(contacts.length > 0);
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <div className="auto-tabs" role="tablist">
        {contacts.length > 0 && <button type="button" role="tab" aria-selected={existing} onClick={() => setExisting(true)}>{t("Contacto existente", "Existing contact")}</button>}
        <button type="button" role="tab" aria-selected={!existing} onClick={() => setExisting(false)}>{t("Contacto nuevo", "New contact")}</button>
      </div>
      {existing ? <label className="field">{t("Contacto", "Contact")}<select className="input" name="contact_id" required>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label> : <ContactFields full={false} />}
      <div className="form-grid">
        <label className="field">{t("Busca", "Looking to")}<select className="input" name="kind"><option value="comprador">{t("Comprar", "Buy")}</option><option value="inquilino">{t("Alquilar", "Rent")}</option><option value="propietario">{t("Vender o alquilar su piso (captación)", "Sell or let their flat (acquisition)")}</option></select></label>
        <label className="field">{t("Inmueble", "Property")}<select className="input" name="asset_id"><option value="">{t("— Sin inmueble concreto —", "— No specific property —")}</option>{assets.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
        <label className="field">{t("Presupuesto (€)", "Budget (€)")}<input className="input" name="budget" inputMode="numeric" /></label>
        <label className="field">{t("Zona", "Area")}<input className="input" name="zone" placeholder="Gràcia, Eixample…" /></label>
        <label className="field">{t("Origen", "Source")}<select className="input" name="source"><option value="manual">Manual</option><option value="telefono">{t("Teléfono", "Phone")}</option><option value="whatsapp">WhatsApp</option><option value="portal">{t("Portal", "Portal")}</option><option value="web">Web</option><option value="recomendacion">{t("Recomendación", "Referral")}</option></select></label>
      </div>
      <label className="field">{t("Qué necesita", "What they need")}<textarea className="input txt" name="needs" rows={3} placeholder={t("3 habitaciones, ascensor, mudanza en marzo, hipoteca preaprobada…", "3 bedrooms, lift, moving in March, mortgage pre-approved…")} /></label>
      <div><Submit pending={t("Creando…", "Creating…")}>{t("Crear oportunidad", "Create opportunity")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function ActivityForm({ contactId, assetId, leadId, back }: { contactId?: string; assetId?: string; leadId?: string; back: string }) {
  const t = useT();
  // Cada guardado correcto vacía el formulario (nueva «key»), sin volver a montarlo en cada render.
  const [saved, setSaved] = useState(0);
  const [s, action] = useActionState(async (prev: Awaited<ReturnType<typeof addActivityAction>>, fd: FormData) => {
    const r = await addActivityAction(prev, fd);
    if (r.ok) setSaved((n) => n + 1);
    return r;
  }, {});
  const [kind, setKind] = useState("nota");
  return (
    <form action={action} className="stack" style={{ gap: 8 }} key={saved}>
      {contactId && <input type="hidden" name="contact_id" value={contactId} />}
      {assetId && <input type="hidden" name="asset_id" value={assetId} />}
      {leadId && <input type="hidden" name="lead_id" value={leadId} />}
      <input type="hidden" name="back" value={back} />
      <div className="form-grid">
        <label className="field">{t("Tipo", "Type")}<select className="input" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="nota">{t("Nota", "Note")}</option><option value="llamada">{t("Llamada", "Call")}</option><option value="email">{t("Correo", "Email")}</option><option value="whatsapp">WhatsApp</option><option value="visita">{t("Visita", "Viewing")}</option><option value="tarea">{t("Tarea", "Task")}</option></select></label>
        {(kind === "tarea" || kind === "visita") && <label className="field">{t("Fecha (si es futura, queda en la agenda)", "Date (if in the future, it goes in the schedule)")}<input className="input" type="datetime-local" name="due_at" /></label>}
      </div>
      <textarea className="input txt" name="body" rows={2} required placeholder={kind === "tarea" ? t("Llamar para confirmar la visita…", "Call to confirm the viewing…") : t("Qué ha pasado…", "What happened…")} />
      <div><Submit pending={t("Guardando…", "Saving…")}>{t("Añadir", "Add")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function DeleteContactForm({ id }: { id: string }) {
  const t = useT();
  const [s, action] = useActionState(deleteContactAction, {});
  const [sure, setSure] = useState(false);
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      <label className="crm-check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> {t("Confirmo la supresión: se borran el contacto, sus oportunidades y su actividad.", "I confirm the deletion: the contact, their opportunities and activity will be erased.")}</label>
      <div><button className="btn ghost" type="submit" disabled={!sure}>{t("Suprimir contacto", "Delete contact")}</button></div>
      <Msg s={s} />
    </form>
  );
}

export function ContactsImportForm() {
  const t = useT();
  const [s, action] = useActionState(importContactsAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <h2 style={{ margin: 0 }}>{t("Contactos", "Contacts")}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("Pega el CSV de clientes de tu CRM: nombre, apellidos, email, teléfono, DNI, dirección, tipo (propietario, comprador, inquilino) y consentimiento. No duplicamos: emparejamos por referencia, email o teléfono.", "Paste your CRM's client CSV: first name, surname, email, phone, ID, address, type (owner, buyer, tenant) and consent. We don't duplicate: we match by reference, email or phone.")}</p>
      <textarea className="input" name="csv" rows={6} required placeholder={"nombre;apellidos;email;telefono;tipo\nLaura;Puig;laura@ejemplo.com;600000000;propietaria"} />
      <div><Submit pending={t("Importando…", "Importing…")}>{t("Importar contactos", "Import contacts")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function FeedForm({ url, syncedAt, error }: { url: string | null; syncedAt: string | null; error: string | null }) {
  const t = useT();
  const lang = useLang();
  const [s, action] = useActionState(syncFeedAction, {});
  const imported = (s.data?.imported as number | undefined) ?? 0;
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <h2 style={{ margin: 0 }}>{t("Conectar el CRM por feed XML", "Connect the CRM via XML feed")}</h2>
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("La mayoría de CRM (Inmovilla, Witei, Mobilia…) exportan la cartera en XML para portales (formato Kyero). Pega la dirección del feed: lo leemos ahora y cada noche, damos de alta lo nuevo y actualizamos lo que cambia.", "Most CRMs (Inmovilla, Witei, Mobilia…) export the portfolio as XML for portals (Kyero format). Paste the feed URL: we read it now and every night, add what's new and update what changes.")}</p>
      <label className="field">{t("Dirección del feed", "Feed URL")}<input className="input" name="feed_url" type="url" required defaultValue={url ?? ""} placeholder="https://tucrm.com/export/kyero/agencia.xml" /></label>
      <div><Submit pending={t("Leyendo el feed…", "Reading the feed…")}>{url ? t("Sincronizar ahora", "Sync now") : t("Conectar y sincronizar", "Connect and sync")}</Submit></div>
      {syncedAt && !s.error && <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Última sincronización:", "Last sync:")} {new Date(syncedAt).toLocaleString(locale(lang))}</p>}
      {error && !s.message && <p className="error" style={{ margin: 0 }}>{t("Último error:", "Last error:")} {tr(error, lang)}</p>}
      <Msg s={s} />
      {imported > 0 && <ProcessQueue pending={imported} auto />}
    </form>
  );
}

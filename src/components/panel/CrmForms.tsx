"use client";
import { useActionState, useState } from "react";
import { addActivityAction, createContactAction, createLeadAction, deleteContactAction, importContactsAction, linkContactAction, syncFeedAction, updateContactAction } from "@/app/panel/crm-actions";
import { Msg, Submit } from "./Forms";
import { ProcessQueue } from "./ProcessQueue";

type ContactDefaults = { id?: string; full_name?: string; email?: string | null; phone?: string | null; id_doc?: string | null; address?: string | null; roles?: string[]; notes?: string | null; legal_basis?: string; marketing_consent?: boolean };
type Option = { id: string; label: string };

const ROLES: [string, string][] = [["propietario", "Propietario"], ["comprador", "Comprador"], ["inquilino", "Inquilino"], ["avalista", "Avalista"], ["administrador", "Administrador de fincas"], ["otro", "Otro"]];
const BASES: [string, string][] = [["precontractual", "Medidas precontractuales (lo ha pedido el interesado)"], ["contrato", "Ejecución de un contrato (encargo, arras, alquiler)"], ["consentimiento", "Consentimiento expreso"], ["interes_legitimo", "Interés legítimo (cliente actual)"]];

function ContactFields({ d = {}, full = true }: { d?: ContactDefaults; full?: boolean }) {
  return (
    <>
      <div className="form-grid">
        <label className="field">Nombre y apellidos<input className="input" name="full_name" required defaultValue={d.full_name ?? ""} /></label>
        <label className="field">Email<input className="input" name="email" type="email" defaultValue={d.email ?? ""} /></label>
        <label className="field">Teléfono<input className="input" name="phone" defaultValue={d.phone ?? ""} placeholder="600 000 000" /></label>
        {full && <label className="field">DNI / NIE<input className="input" name="id_doc" defaultValue={d.id_doc ?? ""} placeholder="Solo si hará un contrato" /></label>}
      </div>
      {full && <label className="field">Domicilio para notificaciones<input className="input" name="address" defaultValue={d.address ?? ""} placeholder="Solo si hará un contrato" /></label>}
      {full && (
        <fieldset className="crm-roles"><legend>Papel</legend>
          {ROLES.map(([k, n]) => <label key={k}><input type="checkbox" name="roles" value={k} defaultChecked={d.roles?.includes(k)} /> {n}</label>)}
        </fieldset>
      )}
      <label className="field">Base legal del tratamiento
        <select className="input" name="legal_basis" defaultValue={d.legal_basis ?? "precontractual"}>{BASES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
      </label>
      <label className="crm-check"><input type="checkbox" name="marketing_consent" defaultChecked={d.marketing_consent} /> Acepta recibir comunicaciones comerciales (consentimiento expreso)</label>
      {full && <label className="field">Notas<textarea className="input txt" name="notes" rows={3} defaultValue={d.notes ?? ""} /></label>}
    </>
  );
}

export function ContactForm({ defaults }: { defaults?: ContactDefaults }) {
  const editing = !!defaults?.id;
  const [s, action] = useActionState(editing ? updateContactAction : createContactAction, {});
  const [force, setForce] = useState(false);
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      {editing && <input type="hidden" name="id" value={defaults!.id} />}
      {force && <input type="hidden" name="force" value="1" />}
      <ContactFields d={defaults} />
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <Submit pending="Guardando…">{editing ? "Guardar contacto" : "Crear contacto"}</Submit>
        {!editing && s.error?.startsWith("Ya existe") && <button type="submit" className="btn ghost" onClick={() => setForce(true)}>Es otra persona: crear igualmente</button>}
      </div>
      <Msg s={s} />
    </form>
  );
}

/** Vincular un contacto al inmueble: uno existente o uno nuevo. */
export function LinkContactForm({ assetId, contacts }: { assetId: string; contacts: Option[] }) {
  const [mode, setMode] = useState<"existente" | "nuevo">(contacts.length ? "existente" : "nuevo");
  const [s1, link] = useActionState(linkContactAction, {});
  const [s2, create] = useActionState(createContactAction, {});
  return (
    <div className="stack" style={{ gap: 10 }}>
      <div className="auto-tabs" role="tablist">
        {contacts.length > 0 && <button type="button" role="tab" aria-selected={mode === "existente"} onClick={() => setMode("existente")}>Contacto existente</button>}
        <button type="button" role="tab" aria-selected={mode === "nuevo"} onClick={() => setMode("nuevo")}>Contacto nuevo</button>
      </div>
      {mode === "existente" ? (
        <form action={link} className="stack" style={{ gap: 10 }}>
          <input type="hidden" name="asset_id" value={assetId} />
          <div className="form-grid">
            <label className="field">Contacto<select className="input" name="contact_id" required>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label>
            <label className="field">Papel<select className="input" name="role">{ROLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          </div>
          <div><Submit pending="Vinculando…">Vincular</Submit></div>
          <Msg s={s1} />
        </form>
      ) : (
        <form action={create} className="stack" style={{ gap: 10 }}>
          <input type="hidden" name="asset_id" value={assetId} />
          <label className="field">Papel<select className="input" name="role">{ROLES.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>
          <ContactFields />
          <div><Submit pending="Creando…">Crear y vincular</Submit></div>
          <Msg s={s2} />
        </form>
      )}
    </div>
  );
}

export function LeadForm({ contacts, assets }: { contacts: Option[]; assets: Option[] }) {
  const [s, action] = useActionState(createLeadAction, {});
  const [existing, setExisting] = useState(contacts.length > 0);
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <div className="auto-tabs" role="tablist">
        {contacts.length > 0 && <button type="button" role="tab" aria-selected={existing} onClick={() => setExisting(true)}>Contacto existente</button>}
        <button type="button" role="tab" aria-selected={!existing} onClick={() => setExisting(false)}>Contacto nuevo</button>
      </div>
      {existing ? <label className="field">Contacto<select className="input" name="contact_id" required>{contacts.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></label> : <ContactFields full={false} />}
      <div className="form-grid">
        <label className="field">Busca<select className="input" name="kind"><option value="comprador">Comprar</option><option value="inquilino">Alquilar</option><option value="propietario">Vender o alquilar su piso (captación)</option></select></label>
        <label className="field">Inmueble<select className="input" name="asset_id"><option value="">— Sin inmueble concreto —</option>{assets.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
        <label className="field">Presupuesto (€)<input className="input" name="budget" inputMode="numeric" /></label>
        <label className="field">Zona<input className="input" name="zone" placeholder="Gràcia, Eixample…" /></label>
        <label className="field">Origen<select className="input" name="source"><option value="manual">Manual</option><option value="telefono">Teléfono</option><option value="whatsapp">WhatsApp</option><option value="portal">Portal</option><option value="web">Web</option><option value="recomendacion">Recomendación</option></select></label>
      </div>
      <label className="field">Qué necesita<textarea className="input txt" name="needs" rows={3} placeholder="3 habitaciones, ascensor, mudanza en marzo, hipoteca preaprobada…" /></label>
      <div><Submit pending="Creando…">Crear oportunidad</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function ActivityForm({ contactId, assetId, leadId, back }: { contactId?: string; assetId?: string; leadId?: string; back: string }) {
  const [s, action] = useActionState(addActivityAction, {});
  const [kind, setKind] = useState("nota");
  return (
    <form action={action} className="stack" style={{ gap: 8 }} key={s.ok ? Math.random() : "f"}>
      {contactId && <input type="hidden" name="contact_id" value={contactId} />}
      {assetId && <input type="hidden" name="asset_id" value={assetId} />}
      {leadId && <input type="hidden" name="lead_id" value={leadId} />}
      <input type="hidden" name="back" value={back} />
      <div className="form-grid">
        <label className="field">Tipo<select className="input" name="kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="nota">Nota</option><option value="llamada">Llamada</option><option value="email">Correo</option><option value="whatsapp">WhatsApp</option><option value="visita">Visita</option><option value="tarea">Tarea</option></select></label>
        {(kind === "tarea" || kind === "visita") && <label className="field">Fecha (si es futura, queda en la agenda)<input className="input" type="datetime-local" name="due_at" /></label>}
      </div>
      <textarea className="input txt" name="body" rows={2} required placeholder={kind === "tarea" ? "Llamar para confirmar la visita…" : "Qué ha pasado…"} />
      <div><Submit pending="Guardando…">Añadir</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function DeleteContactForm({ id }: { id: string }) {
  const [s, action] = useActionState(deleteContactAction, {});
  const [sure, setSure] = useState(false);
  return (
    <form action={action} className="stack" style={{ gap: 8 }}>
      <input type="hidden" name="id" value={id} />
      <label className="crm-check"><input type="checkbox" checked={sure} onChange={(e) => setSure(e.target.checked)} /> Confirmo la supresión: se borran el contacto, sus oportunidades y su actividad.</label>
      <div><button className="btn ghost" type="submit" disabled={!sure}>Suprimir contacto</button></div>
      <Msg s={s} />
    </form>
  );
}

export function ContactsImportForm() {
  const [s, action] = useActionState(importContactsAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Contactos</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Pega el CSV de clientes de tu CRM: nombre, apellidos, email, teléfono, DNI, dirección, tipo (propietario, comprador, inquilino) y consentimiento. No duplicamos: emparejamos por referencia, email o teléfono.</p>
      <textarea className="input" name="csv" rows={6} required placeholder={"nombre;apellidos;email;telefono;tipo\nLaura;Puig;laura@ejemplo.com;600000000;propietaria"} />
      <div><Submit pending="Importando…">Importar contactos</Submit></div>
      <Msg s={s} />
    </form>
  );
}

export function FeedForm({ url, syncedAt, error }: { url: string | null; syncedAt: string | null; error: string | null }) {
  const [s, action] = useActionState(syncFeedAction, {});
  const imported = (s.data?.imported as number | undefined) ?? 0;
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Conectar el CRM por feed XML</h2>
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>La mayoría de CRM (Inmovilla, Witei, Mobilia…) exportan la cartera en XML para portales (formato Kyero). Pega la dirección del feed: lo leemos ahora y cada noche, damos de alta lo nuevo y actualizamos lo que cambia.</p>
      <label className="field">Dirección del feed<input className="input" name="feed_url" type="url" required defaultValue={url ?? ""} placeholder="https://tucrm.com/export/kyero/agencia.xml" /></label>
      <div><Submit pending="Leyendo el feed…">{url ? "Sincronizar ahora" : "Conectar y sincronizar"}</Submit></div>
      {syncedAt && !s.error && <p className="muted" style={{ margin: 0, fontSize: 13 }}>Última sincronización: {new Date(syncedAt).toLocaleString("es-ES")}</p>}
      {error && !s.message && <p className="error" style={{ margin: 0 }}>Último error: {error}</p>}
      <Msg s={s} />
      {imported > 0 && <ProcessQueue pending={imported} auto />}
    </form>
  );
}

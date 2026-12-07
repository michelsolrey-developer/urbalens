"use client";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "@/i18n/Link";
import { useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import {
  addAssetAction, addDocumentAction, changeRoleAction, createAgencyAction, createApiKeyAction, importAction, inviteAction, previewImportAction, shareAction, updateAgencyAction,
  type ActionState,
} from "@/app/panel/actions";
import { CopyField } from "./CopyField";
import { ASSIGNABLE, ROLE_LABEL, type Role } from "@/lib/agency/roles-core";
import { ProcessQueue } from "./ProcessQueue";

export function Submit({ children, pending: label }: { children: React.ReactNode; pending: string }) {
  const { pending } = useFormStatus();
  return <button className="btn acc" type="submit" disabled={pending}>{pending ? label : children}</button>;
}

/**
 * Resultado de una acción. Los errores y los mensajes con información se quedan; las confirmaciones
 * breves («Guardado.») se van solas a los 4 s.
 */
export function Msg({ s }: { s: ActionState }) {
  const lang = useLang();
  const [leaving, setLeaving] = useState<ActionState | null>(null);
  const [gone, setGone] = useState<ActionState | null>(null);
  useEffect(() => {
    if (!s.message || s.error || s.data || s.message.length > 32 || s.message.includes(":")) return;
    const a = setTimeout(() => setLeaving(s), 4000), b = setTimeout(() => setGone(s), 4300);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [s]);
  if (s.error) return <p className="error" role="alert">{tr(s.error, lang)}</p>;
  if (s.message && gone !== s) return <p className={leaving === s ? "ok-msg leaving" : "ok-msg"} role="status">{tr(s.message, lang)}</p>;
  return null;
}

/* ------------------------------ Agencia ------------------------------ */

type AgencyDefaults = { name?: string; brand_color?: string; logo_url?: string | null; website?: string | null; contact_email?: string | null; contact_phone?: string | null };

export function AgencyForm({ mode, defaults = {} }: { mode: "alta" | "ajustes"; defaults?: AgencyDefaults }) {
  const t = useT();
  const [s, action] = useActionState(mode === "alta" ? createAgencyAction : updateAgencyAction, {});
  const [color, setColor] = useState(defaults.brand_color ?? "#0F5B57");
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <div className="form-grid">
        <label className="field">{t("Nombre de la agencia", "Agency name")}<input className="input" name="name" required defaultValue={defaults.name ?? ""} placeholder="Finques Gràcia" /></label>
        <label className="field">{t("Color de marca", "Brand colour")}
          <span style={{ display: "flex", gap: 8 }}>
            <input type="color" aria-label={t("Elegir color", "Choose colour")} value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 44, height: 42, border: "1px solid var(--line)", borderRadius: 10, background: "var(--surface)" }} />
            <input className="input" name="brand_color" value={color} onChange={(e) => setColor(e.target.value)} pattern="#[0-9a-fA-F]{6}" style={{ flex: 1 }} />
          </span>
        </label>
        <label className="field">{t("URL del logotipo", "Logo URL")}<input className="input" name="logo_url" type="url" defaultValue={defaults.logo_url ?? ""} placeholder="https://tuagencia.com/logo.png" /></label>
        <label className="field">{t("Web", "Website")}<input className="input" name="website" type="url" defaultValue={defaults.website ?? ""} placeholder="https://tuagencia.com" /></label>
        <label className="field">{t("Email de contacto", "Contact email")}<input className="input" name="contact_email" type="email" defaultValue={defaults.contact_email ?? ""} /></label>
        <label className="field">{t("Teléfono", "Phone")}<input className="input" name="contact_phone" defaultValue={defaults.contact_phone ?? ""} /></label>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("El nombre, el logotipo, el color y el contacto aparecen en los informes que compartes con tus clientes.", "Your name, logo, colour and contact details appear on the reports you share with your clients.")}</p>
      <div><Submit pending={t("Guardando…", "Saving…")}>{mode === "alta" ? t("Crear agencia", "Create agency") : t("Guardar marca", "Save branding")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

/* ------------------------------ Cartera ------------------------------ */

export function AssetForm() {
  const t = useT();
  const [s, action] = useActionState(addAssetAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <label className="field">{t("Dirección o referencia catastral", "Address or cadastral reference")}<input className="input" name="query" required placeholder={t("Carrer de Verdi 34, Barcelona · o 0427610DF3802G", "Carrer de Verdi 34, Barcelona · or 0427610DF3802G")} /></label>
      <div className="form-grid">
        <label className="field">{t("Planta", "Floor")}<input className="input" name="floor" placeholder="3 · PR · BJ" /></label>
        <label className="field">{t("Puerta", "Door")}<input className="input" name="door" placeholder="1" /></label>
        <label className="field">{t("Operación", "Transaction")}
          <select className="input" name="operation" defaultValue="venta"><option value="venta">{t("Venta", "Sale")}</option><option value="alquiler">{t("Alquiler", "Rental")}</option><option value="alquiler_temporada">{t("Alquiler de temporada", "Seasonal rental")}</option></select>
        </label>
        <label className="field">{t("Precio (€ o €/mes)", "Price (€ or €/month)")}<input className="input" name="price" inputMode="decimal" /></label>
        <label className="field">{t("Superficie anunciada (m²)", "Advertised area (m²)")}<input className="input" name="m2" inputMode="decimal" /></label>
        <label className="field">{t("Referencia en tu CRM", "Reference in your CRM")}<input className="input" name="external_ref" placeholder="A-1024" /></label>
      </div>
      <label className="field">{t("Título interno (opcional)", "Internal title (optional)")}<input className="input" name="title" placeholder={t("Ático con terraza en Gràcia", "Penthouse with terrace in Gràcia")} /></label>
      <div><Submit pending={t("Añadiendo…", "Adding…")}>{t("Añadir y generar informe", "Add and generate report")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

type Preview = { columns: Record<string, string>; total: number; valid: number; sample: Record<string, unknown>[]; csv: string };
const COL_EN: Record<string, string> = { external_ref: "CRM ref.", address: "Address", ref_catastral: "Cadastral ref.", floor: "Floor", door: "Door", operation: "Transaction", price: "Price", m2: "m²", title: "Title" };
const COL_LABEL: Record<string, string> = { external_ref: "Ref. CRM", address: "Dirección", ref_catastral: "Ref. catastral", floor: "Planta", door: "Puerta", operation: "Operación", price: "Precio", m2: "m²", title: "Título" };

export function ImportForm() {
  const t = useT();
  const lang = useLang();
  const [prev, previewAction] = useActionState(previewImportAction, {});
  const [res, importRun] = useActionState(importAction, {});
  const [csv, setCsv] = useState("");
  const p = prev.data as Preview | undefined;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    const buf = await f.arrayBuffer();
    // Los CRM exportan en UTF-8 o en Windows-1252: probamos UTF-8 y, si hay caracteres rotos, Latin-1.
    let text = new TextDecoder("utf-8").decode(buf);
    if (text.includes("�")) text = new TextDecoder("windows-1252").decode(buf);
    setCsv(text);
  }

  if (res.ok) {
    return (
      <div className="stack">
        <Msg s={res} />
        <ProcessQueue pending={Number(res.data?.imported ?? 0)} />
        <p><Link href="/panel/inmuebles">{t("Ver la cartera", "View portfolio")}</Link></p>
      </div>
    );
  }

  return (
    <div className="stack">
      <form action={previewAction} className="card stack" style={{ padding: 18 }}>
        <label className="field">{t("Archivo CSV exportado del CRM", "CSV file exported from the CRM")}<input type="file" accept=".csv,.txt,text/csv" onChange={onFile} /></label>
        <label className="field">{t("O pega aquí las filas (con cabecera)", "Or paste the rows here (with header)")}<textarea className="input" name="csv" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"Referencia;Dirección;Planta;Puerta;Operación;Precio;m2\nA-101;Carrer de Verdi 34;3;1;Venta;390000;75"} /></label>
        <div><Submit pending={t("Leyendo…", "Reading…")}>{t("Revisar columnas", "Check columns")}</Submit></div>
        <Msg s={prev} />
      </form>
      {p && (
        <form action={importRun} className="card stack" style={{ padding: 18 }}>
          <input type="hidden" name="csv" value={p.csv} />
          <div><b>{p.valid}</b> {t(`de ${p.total} filas tienen dirección o referencia catastral.`, `of ${p.total} rows have an address or cadastral reference.`)}</div>
          <div className="srcs">{Object.entries(p.columns).map(([k, v]) => <span key={k} className="chip ok"><i />{(lang === "en" ? COL_EN[k] : COL_LABEL[k]) ?? k} ← «{v}»</span>)}</div>
          <div className="tbl-wrap"><table className="tbl"><thead><tr>{Object.keys(p.columns).map((k) => <th key={k}>{(lang === "en" ? COL_EN[k] : COL_LABEL[k]) ?? k}</th>)}</tr></thead>
            <tbody>{p.sample.map((r, i) => <tr key={i}>{Object.keys(p.columns).map((k) => <td key={k}>{String(r[k] ?? "")}</td>)}</tr>)}</tbody></table></div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Si una referencia del CRM ya existe, se actualiza en lugar de duplicarse.", "If a CRM reference already exists, it is updated instead of duplicated.")}</p>
          <div><Submit pending={t("Importando…", "Importing…")}>{t(`Importar ${p.valid} inmuebles`, `Import ${p.valid} properties`)}</Submit></div>
          <Msg s={res} />
        </form>
      )}
    </div>
  );
}

/* ------------------------------ Expediente ------------------------------ */

const DOC_OPTIONS: [string, string][] = [
  ["cee", "Certificado energético"], ["cedula", "Cédula de habitabilidad"], ["nota_simple", "Nota simple"], ["ite", "Informe o certificado ITE"],
  ["ibi", "Recibo del IBI"], ["deudas", "Certificado de deudas con la comunidad"], ["actas", "Actas de la comunidad"], ["otro", "Otro"],
];

export function DocumentForm({ assetId, initialKind }: { assetId: string; initialKind?: string }) {
  const lang = useLang();
  const t = useT();
  const [s, action] = useActionState(addDocumentAction, {});
  return (
    <form action={action} className="stack" style={{ gap: 10 }}>
      <input type="hidden" name="asset_id" value={assetId} />
      <label className="field">{t("Documento", "Document")}<select className="input" name="kind" defaultValue={initialKind ?? "cee"}>{DOC_OPTIONS.map(([k, l]) => <option key={k} value={k}>{tr(l, lang)}</option>)}</select></label>
      <label className="field">{t("Texto del documento", "Document text")}<textarea className="input txt" name="text" required rows={6} placeholder={t("Pega el texto del PDF…", "Paste the PDF text…")} /></label>
      <div><Submit pending={t("Leyendo con IA…", "Reading with AI…")}>{t("Añadir al expediente", "Add to file")}</Submit></div>
      <Msg s={s} />
          </form>
  );
}

export function ShareForm({ assetId, defaultAgent }: { assetId: string; defaultAgent: string }) {
  const t = useT();
  const [s, action] = useActionState(shareAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <input type="hidden" name="asset_id" value={assetId} />
      <label className="field">{t("Firma del agente", "Agent signature")}<input className="input" name="agent_name" defaultValue={defaultAgent} /></label>
      <label className="field">{t("Comentario para el cliente (opcional)", "Comment for the client (optional)")}<textarea className="input" name="comment" style={{ minHeight: 110, fontFamily: "var(--f-body)" }} placeholder={t("La comunidad aprobó la rehabilitación de fachada en 2024; ya está pagada.", "The owners' association approved the facade renovation in 2024; it's already paid.")} /></label>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Los datos verificados no se pueden editar. Tu comentario aparece aparte y firmado.", "Verified data can't be edited. Your comment appears separately and signed.")}</p>
      <div><Submit pending={t("Creando…", "Creating…")}>{t("Crear enlace con mi marca", "Create branded link")}</Submit></div>
      <Msg s={s} />
      {typeof s.data?.url === "string" && <CopyField value={s.data.url} />}
    </form>
  );
}

/* ------------------------------ Equipo y API ------------------------------ */

export function InviteForm() {
  const t = useT();
  const [s, action] = useActionState(inviteAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <div className="form-grid">
        <label className="field">{t("Email", "Email")}<input className="input" name="email" type="email" required /></label>
        <label className="field">{t("Rol", "Role")}<RoleSelect defaultValue="viewer" /></label>
      </div>
      <div><Submit pending={t("Creando…", "Creating…")}>{t("Crear invitación", "Create invitation")}</Submit></div>
      <Msg s={s} />
      {typeof s.data?.link === "string" && <CopyField value={s.data.link} />}
    </form>
  );
}

function RoleSelect({ defaultValue, label }: { defaultValue: Role; label?: string }) {
  const t = useT();
  return (
    <select className="input" name="role" defaultValue={defaultValue} aria-label={label}>
      {ASSIGNABLE.map((r) => <option key={r} value={r}>{t(...ROLE_LABEL[r])}</option>)}
    </select>
  );
}

/** Cambiar el rol de alguien del equipo (solo administradores). */
export function RoleForm({ userId, role, email }: { userId: string; role: Role; email: string }) {
  const t = useT();
  const [s, action] = useActionState(changeRoleAction, {});
  return (
    <form action={action} className="role-form">
      <input type="hidden" name="user_id" value={userId} />
      <RoleSelect defaultValue={role} label={t(`Rol de ${email}`, `Role of ${email}`)} />
      <Submit pending={t("Guardando…", "Saving…")}>{t("Cambiar", "Change")}</Submit>
      <Msg s={s} />
    </form>
  );
}

export function ApiKeyForm() {
  const t = useT();
  const [s, action] = useActionState(createApiKeyAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <label className="field">{t("Nombre de la integración", "Integration name")}<input className="input" name="name" placeholder="Inmovilla, Witei, Mobilia…" /></label>
      <div><Submit pending={t("Creando…", "Creating…")}>{t("Crear clave de API", "Create API key")}</Submit></div>
      <Msg s={s} />
      {typeof s.data?.key === "string" && (<><p className="ok-msg" style={{ margin: 0 }}>{t("Copia la clave ahora: no se volverá a mostrar.", "Copy the key now: it won't be shown again.")}</p><CopyField value={s.data.key} /></>)}
    </form>
  );
}

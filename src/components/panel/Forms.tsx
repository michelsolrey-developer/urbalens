"use client";
import { useActionState, useState } from "react";
import { useFormStatus } from "react-dom";
import Link from "next/link";
import {
  addAssetAction, addDocumentAction, createAgencyAction, createApiKeyAction, importAction, inviteAction, previewImportAction, shareAction, updateAgencyAction,
  type ActionState,
} from "@/app/panel/actions";
import { CopyField } from "./CopyField";
import { ProcessQueue } from "./ProcessQueue";

export function Submit({ children, pending: label }: { children: React.ReactNode; pending: string }) {
  const { pending } = useFormStatus();
  return <button className="btn acc" type="submit" disabled={pending}>{pending ? label : children}</button>;
}

export function Msg({ s }: { s: ActionState }) {
  if (s.error) return <p className="error" role="alert">{s.error}</p>;
  if (s.message) return <p className="ok-msg" role="status">{s.message}</p>;
  return null;
}

/* ------------------------------ Agencia ------------------------------ */

type AgencyDefaults = { name?: string; brand_color?: string; logo_url?: string | null; website?: string | null; contact_email?: string | null; contact_phone?: string | null };

export function AgencyForm({ mode, defaults = {} }: { mode: "alta" | "ajustes"; defaults?: AgencyDefaults }) {
  const [s, action] = useActionState(mode === "alta" ? createAgencyAction : updateAgencyAction, {});
  const [color, setColor] = useState(defaults.brand_color ?? "#0F5B57");
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <div className="form-grid">
        <label className="field">Nombre de la agencia<input className="input" name="name" required defaultValue={defaults.name ?? ""} placeholder="Finques Gràcia" /></label>
        <label className="field">Color de marca
          <span style={{ display: "flex", gap: 8 }}>
            <input type="color" aria-label="Elegir color" value={color} onChange={(e) => setColor(e.target.value)} style={{ width: 44, height: 42, border: "1px solid var(--line)", borderRadius: 10, background: "var(--surface)" }} />
            <input className="input" name="brand_color" value={color} onChange={(e) => setColor(e.target.value)} pattern="#[0-9a-fA-F]{6}" style={{ flex: 1 }} />
          </span>
        </label>
        <label className="field">URL del logotipo<input className="input" name="logo_url" type="url" defaultValue={defaults.logo_url ?? ""} placeholder="https://tuagencia.com/logo.png" /></label>
        <label className="field">Web<input className="input" name="website" type="url" defaultValue={defaults.website ?? ""} placeholder="https://tuagencia.com" /></label>
        <label className="field">Email de contacto<input className="input" name="contact_email" type="email" defaultValue={defaults.contact_email ?? ""} /></label>
        <label className="field">Teléfono<input className="input" name="contact_phone" defaultValue={defaults.contact_phone ?? ""} /></label>
      </div>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>El nombre, el logotipo, el color y el contacto aparecen en los informes que compartes con tus clientes.</p>
      <div><Submit pending="Guardando…">{mode === "alta" ? "Crear agencia" : "Guardar marca"}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

/* ------------------------------ Cartera ------------------------------ */

export function AssetForm() {
  const [s, action] = useActionState(addAssetAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <label className="field">Dirección o referencia catastral<input className="input" name="query" required placeholder="Carrer de Verdi 34, Barcelona · o 0427610DF3802G" /></label>
      <div className="form-grid">
        <label className="field">Planta<input className="input" name="floor" placeholder="3 · PR · BJ" /></label>
        <label className="field">Puerta<input className="input" name="door" placeholder="1" /></label>
        <label className="field">Operación
          <select className="input" name="operation" defaultValue="venta"><option value="venta">Venta</option><option value="alquiler">Alquiler</option><option value="alquiler_temporada">Alquiler de temporada</option></select>
        </label>
        <label className="field">Precio (€ o €/mes)<input className="input" name="price" inputMode="decimal" /></label>
        <label className="field">Superficie anunciada (m²)<input className="input" name="m2" inputMode="decimal" /></label>
        <label className="field">Referencia en tu CRM<input className="input" name="external_ref" placeholder="A-1024" /></label>
      </div>
      <label className="field">Título interno (opcional)<input className="input" name="title" placeholder="Ático con terraza en Gràcia" /></label>
      <div><Submit pending="Añadiendo…">Añadir y generar informe</Submit></div>
      <Msg s={s} />
    </form>
  );
}

type Preview = { columns: Record<string, string>; total: number; valid: number; sample: Record<string, unknown>[]; csv: string };
const COL_LABEL: Record<string, string> = { external_ref: "Ref. CRM", address: "Dirección", ref_catastral: "Ref. catastral", floor: "Planta", door: "Puerta", operation: "Operación", price: "Precio", m2: "m²", title: "Título" };

export function ImportForm() {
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
        <p><Link href="/panel/inmuebles">Ver la cartera</Link></p>
      </div>
    );
  }

  return (
    <div className="stack">
      <form action={previewAction} className="card stack" style={{ padding: 18 }}>
        <label className="field">Archivo CSV exportado del CRM<input type="file" accept=".csv,.txt,text/csv" onChange={onFile} /></label>
        <label className="field">O pega aquí las filas (con cabecera)<textarea className="input" name="csv" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={"Referencia;Dirección;Planta;Puerta;Operación;Precio;m2\nA-101;Carrer de Verdi 34;3;1;Venta;390000;75"} /></label>
        <div><Submit pending="Leyendo…">Revisar columnas</Submit></div>
        <Msg s={prev} />
      </form>
      {p && (
        <form action={importRun} className="card stack" style={{ padding: 18 }}>
          <input type="hidden" name="csv" value={p.csv} />
          <div><b>{p.valid}</b> de {p.total} filas tienen dirección o referencia catastral.</div>
          <div className="srcs">{Object.entries(p.columns).map(([k, v]) => <span key={k} className="chip ok"><i />{COL_LABEL[k] ?? k} ← «{v}»</span>)}</div>
          <div className="tbl-wrap"><table className="tbl"><thead><tr>{Object.keys(p.columns).map((k) => <th key={k}>{COL_LABEL[k] ?? k}</th>)}</tr></thead>
            <tbody>{p.sample.map((r, i) => <tr key={i}>{Object.keys(p.columns).map((k) => <td key={k}>{String(r[k] ?? "")}</td>)}</tr>)}</tbody></table></div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>Si una referencia del CRM ya existe, se actualiza en lugar de duplicarse.</p>
          <div><Submit pending="Importando…">Importar {p.valid} inmuebles</Submit></div>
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
  const [s, action] = useActionState(addDocumentAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }} id="documento">
      <input type="hidden" name="asset_id" value={assetId} />
      <label className="field">Documento<select className="input" name="kind" defaultValue={initialKind ?? "cee"}>{DOC_OPTIONS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      <label className="field">Texto del documento<textarea className="input" name="text" required placeholder="Pega el texto del PDF…" /></label>
      <div><Submit pending="Leyendo con IA…">Añadir al expediente</Submit></div>
      <Msg s={s} />
      <div className="disc">Extraemos fechas y datos y los cruzamos con Catastro. No guardamos nombres ni DNI. No es asesoramiento jurídico.</div>
    </form>
  );
}

export function ShareForm({ assetId, defaultAgent }: { assetId: string; defaultAgent: string }) {
  const [s, action] = useActionState(shareAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <input type="hidden" name="asset_id" value={assetId} />
      <label className="field">Firma del agente<input className="input" name="agent_name" defaultValue={defaultAgent} /></label>
      <label className="field">Comentario para el cliente (opcional)<textarea className="input" name="comment" style={{ minHeight: 110, fontFamily: "var(--f-body)" }} placeholder="La comunidad aprobó la rehabilitación de fachada en 2024; ya está pagada." /></label>
      <p className="muted" style={{ margin: 0, fontSize: 13 }}>Los datos verificados no se pueden editar. Tu comentario aparece aparte y firmado.</p>
      <div><Submit pending="Creando…">Crear enlace con mi marca</Submit></div>
      <Msg s={s} />
      {typeof s.data?.url === "string" && <CopyField value={s.data.url} />}
    </form>
  );
}

/* ------------------------------ Equipo y API ------------------------------ */

export function InviteForm() {
  const [s, action] = useActionState(inviteAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <div className="form-grid">
        <label className="field">Email del agente<input className="input" name="email" type="email" required /></label>
        <label className="field">Rol<select className="input" name="role" defaultValue="agent"><option value="agent">Agente</option><option value="admin">Administrador</option></select></label>
      </div>
      <div><Submit pending="Creando…">Crear invitación</Submit></div>
      <Msg s={s} />
      {typeof s.data?.link === "string" && <CopyField value={s.data.link} />}
    </form>
  );
}

export function ApiKeyForm() {
  const [s, action] = useActionState(createApiKeyAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <label className="field">Nombre de la integración<input className="input" name="name" placeholder="Inmovilla, Witei, Mobilia…" /></label>
      <div><Submit pending="Creando…">Crear clave de API</Submit></div>
      <Msg s={s} />
      {typeof s.data?.key === "string" && (<><p className="ok-msg" style={{ margin: 0 }}>Copia la clave ahora: no se volverá a mostrar.</p><CopyField value={s.data.key} /></>)}
    </form>
  );
}

"use client";
import Link from "@/i18n/Link";
import { useEffect, useRef, useState } from "react";
import { Bubble, RichText, Send, Typing } from "./Assistant";
import { ACTION_TITLE, ACTION_TITLE_EN, TOOL_LABEL, TOOL_LABEL_EN, type AgentAction, type ActionType, type ToolName } from "@/lib/agency/agent-core";
import { useLang, useLocalize, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import type { Lang } from "@/i18n/core";
import { FilingCard } from "./AgentFiling";
import { MAX_ATTACH, type Attachment } from "@/lib/agency/agent-core";
import { validateFile } from "@/lib/agency/files-core";
import "./assistant.css";

export type AgentMessageView = { role: "user" | "assistant"; text: string; at: string; actions?: string[]; note?: boolean; attachments?: Attachment[] };
export type AgentChatView = { id: string; messages: AgentMessageView[]; actions: AgentAction[] };

/* ------------------------------ Campos editables de cada propuesta ------------------------------ */

type Field = { path: string; label: string; kind: "text" | "textarea" | "number" | "select" | "roles" | "multi" | "list" | "datetime"; options?: [string, string][] };

/* Textos que devuelve el servidor (resultados y notas del sistema) en inglés. */
const TITLE_EN = Object.fromEntries((Object.keys(ACTION_TITLE) as ActionType[]).map((k) => [ACTION_TITLE[k].toLowerCase(), ACTION_TITLE_EN[k].toLowerCase()]));
const TOOL_EN = Object.fromEntries((Object.keys(TOOL_LABEL) as ToolName[]).map((k) => [TOOL_LABEL[k], TOOL_LABEL_EN[k]]));
const KIND_EN: Record<string, string> = { nota: "note", llamada: "call", email: "email", whatsapp: "WhatsApp", visita: "viewing", tarea: "task" };
function agentText(s: string, lang: Lang): string {
  if (lang !== "en" || !s) return s;
  const known = tr(s, lang);
  if (known !== s) return known;
  return s
    .replace(/^\[Nota del sistema\] La persona ha confirmado «(.+?)»: /, (_, w) => `Confirmed «${TITLE_EN[w] ?? w}»: `)
    .replace(/^\[Nota del sistema\] La persona ha descartado «(.+?)»\.$/, (_, w) => `Discarded «${TITLE_EN[w] ?? w}».`)
    .replace(/^\[Nota del sistema\] «(.+?)» no se pudo guardar: /, (_, w) => `«${TITLE_EN[w] ?? w}» couldn't be saved: `)
    .replace(/contacto «(.+?)» creado \(id ([^)]+)\)/g, "contact «$1» created (id $2)")
    .replace(/contacto «(.+?)» \(id ([^)]+)\)/g, "contact «$1» (id $2)")
    .replace(/oportunidad creada \(id ([^)]+)\)( en «Nuevo»)?/g, (_, id, n) => `opportunity created (id ${id})${n ? " in «New»" : ""}`)
    .replace("nota guardada en la actividad", "note saved to activity")
    .replace(/oportunidad movida a «(.+?)»/, (_, st) => `opportunity moved to «${tr(st, lang)}»`).replace(" (motivo: ", " (reason: ")
    .replace(/^(\w+) programada para el (.+)$/, (_, k, d) => `${KIND_EN[k] ?? k} scheduled for ${d}`)
    .replace(/^(\w+) guardada en la actividad$/, (_, k) => `${KIND_EN[k] ?? k} saved to activity`)
    .replace(/^Ya hay (un contacto|contactos) con ese email o teléfono\. Elige uno o crea otro igualmente\.$/, (_, n) => `There ${n === "un contacto" ? "is already a contact" : "are already contacts"} with that email or phone. Pick one or create another anyway.`)
    .replace(/^Revisa los datos: /, "Check the details: ")
    .replace(/^(\d+) archivos? archivados? en «(.+)» \((.+)\)$/, (_, n, where, what) => `${n} file${n === "1" ? "" : "s"} filed in «${where}» (${String(what).replace(/(\d+) a fotos y multimedia/, "$1 to photos and media").replace(/(\d+) a documentos/, "$1 to documents").replace(" y ", " and ")})`)
    .replace(/^Aún no se ha subido ningún archivo\. Vuelve a adjuntarlos y confirma\.$/, "No file has been uploaded yet. Attach them again and confirm.")
    .replace(/^hecho$/, "done");
}
type T = (es: string, en: string) => string;
const LEAD_KIND = (t: T): [string, string][] => [["comprador", t("Comprar", "Buy")], ["inquilino", t("Alquilar", "Rent")], ["propietario", t("Captación (vende o alquila)", "Acquisition (selling or letting)")]];
const STAGES = (t: T): [string, string][] => [["nuevo", t("Nuevo", "New")], ["contactado", t("Contactado", "Contacted")], ["visita", t("Visita", "Viewing")], ["oferta", t("Oferta", "Offer")], ["ganado", t("Ganado", "Won")], ["perdido", t("Perdido", "Lost")]];
const ACT = (t: T): [string, string][] => [["nota", t("Nota", "Note")], ["llamada", t("Llamada", "Call")], ["email", t("Correo", "Email")], ["whatsapp", "WhatsApp"], ["visita", t("Visita (agenda)", "Viewing (schedule)")], ["tarea", t("Tarea (agenda)", "Task (schedule)")]];
const CANAL = (t: T): [string, string][] => [["", "—"], ["email", t("Correo", "Email")], ["whatsapp", "WhatsApp"], ["llamada", t("Llamada", "Call")], ["portal", "Portal"], ["web", "Web"], ["otro", t("Otro", "Other")]];
const OFICIOS = (t: T): [string, string][] => [["fontaneria", t("Fontanería", "Plumbing")], ["electricidad", t("Electricidad", "Electrical")], ["cerrajeria", t("Cerrajería", "Locksmith")], ["climatizacion", t("Climatización y calderas", "Heating and AC")], ["electrodomesticos", t("Electrodomésticos", "Appliances")], ["carpinteria", t("Carpintería", "Carpentry")], ["persianas", t("Persianas", "Blinds")], ["cristaleria", t("Cristalería", "Glazing")], ["pintura", t("Pintura", "Painting")], ["albanileria", t("Albañilería", "Building work")], ["humedades", t("Humedades e impermeabilización", "Damp and waterproofing")], ["plagas", t("Control de plagas", "Pest control")], ["limpieza", t("Limpieza", "Cleaning")], ["ascensores", t("Ascensores", "Lifts")], ["jardineria", t("Jardinería", "Gardening")], ["otros", t("Otros", "Other")]];
const AVISO = (t: T): [string, string][] => [["enlace", t("Enlace privado", "Private link")], ["whatsapp", "WhatsApp"], ["email", t("Correo", "Email")]];
const ROLES = (t: T): [string, string][] => [["comprador", t("Comprador", "Buyer")], ["inquilino", t("Inquilino", "Tenant")], ["propietario", t("Propietario", "Owner")], ["avalista", t("Avalista", "Guarantor")], ["administrador", t("Administrador", "Manager")], ["otro", t("Otro", "Other")]];

const contactFields = (pre: string, t: T): Field[] => [
  { path: `${pre}nombre`, label: t("Nombre", "Name"), kind: "text" },
  { path: `${pre}telefono`, label: t("Teléfono", "Phone"), kind: "text" },
  { path: `${pre}email`, label: "Email", kind: "text" },
  { path: `${pre}roles`, label: t("Roles", "Roles"), kind: "roles" },
  { path: `${pre}notas`, label: t("Notas", "Notes"), kind: "textarea" },
];
const leadFields = (pre: string, t: T): Field[] => [
  { path: `${pre}tipo`, label: t("Tipo", "Type"), kind: "select", options: LEAD_KIND(t) },
  { path: `${pre}presupuesto`, label: t("Presupuesto (€)", "Budget (€)"), kind: "number" },
  { path: `${pre}zona`, label: t("Zona", "Area"), kind: "text" },
  { path: `${pre}necesidades`, label: t("Qué busca", "What they want"), kind: "textarea" },
];

function fieldsFor(a: AgentAction, t: T): Field[] {
  switch (a.type) {
    case "proponer_contacto": return contactFields("", t);
    case "proponer_oportunidad": return leadFields("", t);
    case "registrar_solicitud": return [
      ...(a.input.contacto_nuevo ? contactFields("contacto_nuevo.", t) : []),
      ...(a.input.oportunidad ? leadFields("oportunidad.", t) : []),
      { path: "canal", label: t("Canal", "Channel"), kind: "select", options: CANAL(t) },
      { path: "nota", label: t("Nota para la actividad", "Note for the activity log"), kind: "textarea" },
    ];
    case "mover_oportunidad": return [{ path: "etapa", label: t("Etapa", "Stage"), kind: "select", options: STAGES(t) }, { path: "motivo", label: t("Motivo (si se pierde)", "Reason (if lost)"), kind: "text" }];
    case "proponer_nota": return [{ path: "tipo", label: t("Tipo", "Type"), kind: "select", options: ACT(t) }, { path: "texto", label: t("Texto", "Text"), kind: "textarea" }, { path: "fecha", label: t("Fecha y hora (agenda)", "Date and time (schedule)"), kind: "datetime" }];
    case "archivar_archivos": return [];
    case "proponer_proveedor": return [
      { path: "nombre", label: t("Nombre", "Name"), kind: "text" },
      { path: "empresa", label: t("Empresa", "Company"), kind: "text" },
      { path: "oficios", label: t("Oficios", "Trades"), kind: "multi", options: OFICIOS(t) },
      { path: "zonas", label: t("Zonas (separadas por comas)", "Areas (comma separated)"), kind: "list" },
      { path: "telefono", label: t("Móvil", "Mobile"), kind: "text" },
      { path: "email", label: "Email", kind: "text" },
      { path: "canal", label: t("Cómo le avisamos", "How we notify them"), kind: "select", options: AVISO(t) },
      { path: "precio_salida", label: t("Precio de salida (€)", "Call-out fee (€)"), kind: "number" },
      { path: "notas", label: t("Notas internas", "Internal notes"), kind: "textarea" },
    ];
    case "escribir_en_caso": return [{ path: "texto", label: a.input.persona_id ? t(`Mensaje a ${String(a.input.persona_nombre ?? "la persona")}`, `Message to ${String(a.input.persona_nombre ?? "the person")}`) : t("Nota interna (solo el equipo)", "Internal note (team only)"), kind: "textarea" }];
    case "revisar_mensaje": return [{ path: "decision", label: t("Decisión", "Decision"), kind: "select", options: [["aprobar", t("Aprobar y enviar", "Approve and send")], ["descartar", t("Descartar", "Discard")]] }, { path: "texto", label: t("Texto (si lo corriges)", "Text (if you edit it)"), kind: "textarea" }];
    case "anadir_persona_caso": return [
      { path: "papel", label: t("Papel", "Role"), kind: "select", options: [["propietario", t("Propietario", "Owner")], ["inquilino", t("Inquilino", "Tenant")], ["residente", t("Residente", "Resident")], ["otro", t("Otro", "Other")]] },
      { path: "nombre", label: t("Nombre", "Name"), kind: "text" }, { path: "telefono", label: t("Móvil", "Mobile"), kind: "text" }, { path: "email", label: "Email", kind: "text" },
    ];
    case "acceso_persona_caso": return [{ path: "accion", label: a.input.persona_nombre ? String(a.input.persona_nombre) : t("Persona", "Person"), kind: "select", options: [["nuevo_enlace", t("Crear un enlace nuevo", "Create a new link")], ["quitar", t("Quitar el acceso", "Remove access")]] }];
    case "preparar_respuesta_caso": case "deshacer_mensaje": return [];
    case "revisar_paso_orden": return [{ path: "decision", label: t("Paso", "Step"), kind: "select", options: [["confirmar", t("Confirmar", "Confirm")], ["descartar", t("Descartar", "Discard")], ["deshacer", t("Deshacer", "Undo")]] }];
    case "control_caso": return [{ path: "accion", label: t("Caso", "Case"), kind: "select", options: [["tomar", t("Tomar el control", "Take control")], ["devolver", t("Devolver al Gestor IA", "Hand back to the AI manager")]] }];
    case "cambiar_regla": return [
      { path: "modo", label: t(`Modo · ${String(a.input.accion_nombre ?? a.input.accion ?? "")}`, `Mode · ${String(a.input.accion_nombre ?? a.input.accion ?? "")}`), kind: "select", options: [["sola", t("Sola", "On its own")], ["propuesta", t("Propuesta", "Proposal")], ["persona", t("Siempre una persona", "Always a person")]] },
      { path: "riesgo", label: t("Riesgo", "Risk"), kind: "select", options: [["bajo", t("Bajo", "Low")], ["medio", t("Medio", "Medium")], ["alto", t("Alto", "High")]] },
      ...(a.input.max_eur != null ? [{ path: "max_eur", label: t("Importe máximo (€)", "Maximum amount (€)"), kind: "number" as const }] : []),
    ];
    case "gestionar_impago": return [
      { path: "accion", label: t(`Impago${a.input.inmueble ? ` · ${String(a.input.inmueble)}` : ""}`, `Unpaid rent${a.input.inmueble ? ` · ${String(a.input.inmueble)}` : ""}`), kind: "select", options: [["aprobar_paso", t("Aprobar y enviar el paso", "Approve and send the step")], ["promesa", t("Registrar promesa de pago", "Record a payment promise")], ["pausar", t("Pausar recordatorios", "Pause reminders")], ["reanudar", t("Reanudar recordatorios", "Resume reminders")], ["plan", t("Proponer plan de pagos", "Propose a payment plan")], ["anular_plan", t("Anular el plan", "Cancel the plan")], ["requerimiento", t("Preparar requerimiento (borrador)", "Draft a payment demand")]] },
      ...(a.input.fecha != null || ["promesa", "pausar", "plan"].includes(String(a.input.accion)) ? [{ path: "fecha", label: t("Fecha", "Date"), kind: "text" as const }] : []),
      ...(a.input.importe != null || a.input.accion === "promesa" ? [{ path: "importe", label: t("Importe (€)", "Amount (€)"), kind: "number" as const }] : []),
      ...(a.input.cuotas != null || a.input.accion === "plan" ? [{ path: "cuotas", label: t("Cuotas", "Instalments"), kind: "number" as const }] : []),
      { path: "nota", label: t("Nota (opcional)", "Note (optional)"), kind: "text" },
    ];
    case "gestionar_edificio": {
      const head = t(`Edificio${a.input.etiqueta ? ` · ${String(a.input.etiqueta)}` : ""}`, `Building${a.input.etiqueta ? ` · ${String(a.input.etiqueta)}` : ""}`);
      if (a.input.accion === "crear") return [{ path: "finca", label: t("Finca (referencia o dirección)", "Parcel (reference or address)"), kind: "text" }, { path: "nombre", label: t("Nombre (opcional)", "Name (optional)"), kind: "text" }];
      if (a.input.accion === "editar") return [
        { path: "administrador", label: t(`${head} · administrador de fincas`, `${head} · property manager`), kind: "text" },
        { path: "telefono_admin", label: t("Teléfono del administrador", "Manager phone"), kind: "text" },
        { path: "correo_admin", label: t("Correo del administrador", "Manager email"), kind: "text" },
        { path: "ite_ultima", label: t("Última ITE (AAAA-MM-DD)", "Last inspection (YYYY-MM-DD)"), kind: "text" },
        { path: "ite_resultado", label: t("Resultado de la ITE", "Inspection result"), kind: "select", options: [["favorable", t("Favorable", "Passed")], ["condicionada", t("Condicionada", "Conditional")], ["desfavorable", t("Desfavorable", "Failed")]] },
        { path: "ite_proxima", label: t("Próxima ITE (AAAA-MM-DD)", "Next inspection (YYYY-MM-DD)"), kind: "text" },
      ];
      return [];
    }
    case "gestionar_cliente": {
      const head = t(`Cliente${a.input.etiqueta ? ` · ${String(a.input.etiqueta)}` : ""}`, `Client${a.input.etiqueta ? ` · ${String(a.input.etiqueta)}` : ""}`);
      if (a.input.accion === "crear" || a.input.accion === "editar") return [
        ...(a.input.accion === "crear" ? [{ path: "tipo", label: t("Tipo", "Type"), kind: "select" as const, options: [["sociedad", t("Sociedad", "Company")], ["persona", t("Persona", "Person")]] as [string, string][] }] : []),
        { path: "nombre", label: a.input.accion === "editar" ? t(`${head} · nombre`, `${head} · name`) : t("Nombre o razón social", "Name or company name"), kind: "text" },
        { path: "nif", label: t("NIF / CIF", "Tax ID"), kind: "text" },
        { path: "correo", label: t("Correo para informes", "Email for reports"), kind: "text" },
        { path: "telefono", label: t("Teléfono", "Phone"), kind: "text" },
        { path: "honorarios", label: t("Honorarios", "Fee"), kind: "select", options: [["pct", t("% de lo cobrado", "% of collected rent")], ["fija", t("€ al mes por unidad alquilada", "€ per let unit a month")], ["ninguno", t("Sin honorarios", "No fee")]] },
        { path: "honorarios_valor", label: t("Valor de los honorarios", "Fee value"), kind: "number" },
      ];
      if (a.input.accion === "preparar_informe" || a.input.accion === "enviar_informe") return [{ path: "mes", label: t(`${head} · mes (AAAA-MM)`, `${head} · month (YYYY-MM)`), kind: "text" }];
      return [];
    }
    case "ajustar_impagos": return [
      { path: "dia_1", label: t("1.er recordatorio (día)", "1st reminder (day)"), kind: "number" },
      { path: "dia_2", label: t("2.º recordatorio (día)", "2nd reminder (day)"), kind: "number" },
      { path: "dia_3", label: t("3.er recordatorio (día)", "3rd reminder (day)"), kind: "number" },
      { path: "dia_4", label: t("Aviso al propietario (día)", "Owner notice (day)"), kind: "number" },
      { path: "automatico", label: t("Recordatorios", "Reminders"), kind: "select", options: [["si", t("Salen solos", "Sent automatically")], ["no", t("Esperan aprobación", "Wait for approval")]] },
    ];
    case "estado_caso": return [{ path: "estado", label: t("Caso", "Case"), kind: "select", options: [["cerrada", t("Cerrar", "Close")], ["abierta", t("Reabrir", "Reopen")]] }];
    case "encargar_trabajo": return [
      { path: "descripcion", label: t(`Trabajo para ${String(a.input.proveedor_nombre ?? "el proveedor")}`, `Job for ${String(a.input.proveedor_nombre ?? "the supplier")}`), kind: "textarea" },
      { path: "acceso", label: t("Cómo entrar", "How to get in"), kind: "text" },
      { path: "pedir_presupuesto", label: t("Pedir presupuesto antes", "Ask for a quote first"), kind: "select", options: [["si", t("Sí", "Yes")], ["no", "No"]] },
    ];
    case "mover_orden": return [
      { path: "accion", label: t("Paso", "Step"), kind: "select", options: [["enviar", t("Enviar al proveedor", "Send to supplier")], ["aceptar", t("Marcar como aceptado", "Mark as accepted")], ["rechazar", t("Marcar como rechazado", "Mark as rejected")], ["aprobar", t("Aprobar el presupuesto", "Approve the quote")], ["propietario", t("Pedir al propietario", "Ask the owner")], ["verificar", t("Confirmar que está resuelto", "Confirm it's fixed")], ["no_resuelto", t("No está resuelto", "Not fixed")], ["cancelar", t("Cancelar la orden", "Cancel the job")]] },
      { path: "nota", label: t("Nota (opcional)", "Note (optional)"), kind: "text" },
    ];
    case "activar_proveedor": return [{ path: "estado", label: a.input.nombre ? String(a.input.nombre) : t("Proveedor", "Supplier"), kind: "select", options: [["activo", t("Activo", "Active")], ["pausado", t("Pausado", "Paused")]] }];
  }
}

const get = (o: Record<string, unknown>, path: string): unknown => path.split(".").reduce<unknown>((x, k) => (x && typeof x === "object" ? (x as Record<string, unknown>)[k] : undefined), o);
function set(o: Record<string, unknown>, path: string, v: unknown): Record<string, unknown> {
  const [k, ...rest] = path.split(".");
  if (!rest.length) return { ...o, [k]: v };
  return { ...o, [k]: set((o[k] as Record<string, unknown>) ?? {}, rest.join("."), v) };
}

/** Quita valores vacíos para que la validación no se queje de «""». */
function clean(o: unknown): unknown {
  if (Array.isArray(o)) return o.map((x) => (typeof x === "string" ? x.trim() : x)).filter((x) => x !== "");
  if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => [k, clean(v)]));
  return o;
}

function ActionCard({ chatId, a, onChange, files }: { chatId: string; a: AgentAction; onChange: (a: AgentAction, message?: { text: string; at: string } | null) => void; files: Map<number, File> }) {
  const t = useT();
  const lang = useLang();
  const [draft, setDraft] = useState<Record<string, unknown>>(a.input);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = a.status === "pendiente" || a.status === "error";

  async function decide(decision: "confirmar" | "descartar", extra: { force?: boolean; use_contact_id?: string } = {}) {
    setBusy(true); setErr(null);
    try {
      const res = await fetch(`/api/panel/agente/${chatId}/acciones`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action_id: a.id, decision, input: clean(draft), ...extra }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ? tr(j.error, lang) : t("No se pudo guardar.", "Couldn't save."));
      onChange(j.action);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const linked: { label: string; href: string }[] = [];
  const cid = (a.input.contacto_id as string | undefined) ?? undefined;
  if (cid) linked.push({ label: t("Contacto vinculado", "Linked contact"), href: `/panel/contactos/${cid}` });
  if (a.type !== "archivar_archivos" && (a.input.inmueble_id || (a.input.oportunidad as Record<string, unknown> | undefined)?.inmueble_id)) linked.push({ label: t("Inmueble vinculado", "Linked property"), href: `/panel/inmuebles/${a.input.inmueble_id ?? (a.input.oportunidad as Record<string, unknown>).inmueble_id}` });
  if (a.type === "mover_oportunidad" || a.input.oportunidad_id) linked.push({ label: t("Oportunidad", "Opportunity"), href: "/panel/leads" });

  return (
    <div className={`ag-card ${a.status}`}>
      <div className="ag-card-h">
        <b>{(lang === "en" ? ACTION_TITLE_EN : ACTION_TITLE)[a.type as ActionType]}</b>
        <span className={`chip ${a.status === "hecha" ? "ok" : a.status === "descartada" ? "" : a.status === "error" ? "no" : "warn"}`}><i />{a.status === "hecha" ? t("Guardado", "Saved") : a.status === "descartada" ? t("Descartado", "Discarded") : a.status === "error" ? "Error" : t("Pendiente de confirmar", "Awaiting confirmation")}</span>
      </div>
      {!!linked.length && <div className="ag-links">{linked.map((l) => <Link key={l.label} href={l.href}>{l.label}</Link>)}</div>}
      {open && a.type === "archivar_archivos" ? <FilingCard chatId={chatId} a={a} files={files} onChange={onChange} /> : open ? (
        <div className="ag-fields">
          {fieldsFor(a, t).map((f) => {
            const v = get(draft, f.path);
            const id = `${a.id}-${f.path}`;
            if (f.kind === "list") {
              return <label key={f.path} htmlFor={id} className="wide">{f.label}<input id={id} value={((v as string[] | undefined) ?? []).join(", ")} onChange={(e) => setDraft((d) => set(d, f.path, e.target.value.split(",").map((x, i, all) => (i === all.length - 1 ? x.trimStart() : x.trim()))))} /></label>;
            }
            if (f.kind === "roles" || f.kind === "multi") {
              const cur = (v as string[] | undefined) ?? [];
              return <fieldset key={f.path} className="ag-roles wide"><legend>{f.label}</legend>{(f.kind === "multi" ? f.options! : ROLES(t)).map(([k, n]) => <label key={k}><input type="checkbox" checked={cur.includes(k)} onChange={(e) => setDraft((d) => set(d, f.path, e.target.checked ? [...cur, k] : cur.filter((x) => x !== k)))} />{n}</label>)}</fieldset>;
            }
            return (
              <label key={f.path} htmlFor={id} className={f.kind === "textarea" ? "wide" : undefined}>{f.label}
                {f.kind === "textarea" ? <textarea id={id} rows={3} value={(v as string) ?? ""} onChange={(e) => setDraft((d) => set(d, f.path, e.target.value))} />
                  : f.kind === "select" ? <select id={id} value={(v as string) ?? ""} onChange={(e) => setDraft((d) => set(d, f.path, e.target.value || null))}>{f.options!.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select>
                  : f.kind === "number" ? <input id={id} inputMode="numeric" value={v == null ? "" : String(v)} onChange={(e) => { const n = Number(e.target.value.replace(/\./g, "").replace(",", ".")); setDraft((d) => set(d, f.path, e.target.value === "" ? null : Number.isFinite(n) ? n : v)); }} />
                  : f.kind === "datetime" ? <input id={id} type="datetime-local" value={((v as string) ?? "").slice(0, 16)} onChange={(e) => setDraft((d) => set(d, f.path, e.target.value || null))} />
                  : <input id={id} value={(v as string) ?? ""} onChange={(e) => setDraft((d) => set(d, f.path, e.target.value))} />}
              </label>
            );
          })}
        </div>
      ) : a.result?.text ? <p className="ag-result">{a.status === "hecha" ? t("Hecho: ", "Done: ") : ""}{agentText(a.result.text, lang)}.</p> : null}
      {a.result?.links && a.status === "hecha" && <div className="ag-links">{a.result.links.map((l) => <Link key={l.href + l.label} href={l.href}>{tr(l.label, lang)} →</Link>)}</div>}
      {open && a.result?.duplicates?.length ? (
        <div className="ag-dups"><p>{agentText(a.result.text, lang)}</p>{a.result.duplicates.map((d) => <button key={d.id} type="button" className="btn ghost" disabled={busy} onClick={() => decide("confirmar", { use_contact_id: d.id })}>{t("Usar", "Use")} «{d.full_name}»</button>)}<button type="button" className="as-link" disabled={busy} onClick={() => decide("confirmar", { force: true })}>{t("Crear otro igualmente", "Create another anyway")}</button></div>
      ) : open && a.result?.text ? <p className="ag-err" role="alert">{agentText(a.result.text, lang)}</p> : null}
      {open && a.type !== "archivar_archivos" && (
        <div className="ag-actions">
          <button type="button" className="btn acc" disabled={busy} onClick={() => decide("confirmar")}>{busy ? t("Guardando…", "Saving…") : t("Confirmar", "Confirm")}</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => decide("descartar")}>{t("Descartar", "Discard")}</button>
        </div>
      )}
      {err && <p className="ag-err" role="alert">{err}</p>}
    </div>
  );
}

/* ------------------------------ Conversación ------------------------------ */

const CAPABILITIES = (t: T) => [
  [t("Pega una solicitud", "Paste an enquiry"), t("un correo, WhatsApp o mensaje de portal, y preparo el contacto, la oportunidad y la nota.", "an email, WhatsApp or portal message, and I'll prepare the contact, the opportunity and the note.")],
  [t("Pregunta por tu CRM", "Ask about your CRM"), t("«¿quién busca cerca de la playa?», «¿qué oportunidades están paradas?».", "“who is looking near the beach?”, “which opportunities are stuck?”.")],
  [t("Pide la analítica", "Ask for analytics"), t("embudo, tasa de cierre, clientes nuevos o el trabajo de la IA.", "funnel, win rate, new clients or the AI's work.")],
  [t("Consulta una vivienda", "Look up a home"), t("con su dirección: la busco en el Catastro y preparo el informe.", "by its address: I'll find it in the Cadastre and prepare the report.")],
];

export function AgentChat({ initial, starters, ask }: { initial: AgentChatView | null; starters: string[]; ask?: string }) {
  const t = useT();
  const lang = useLang();
  const L = useLocalize();
  const [chatId, setChatId] = useState<string | null>(initial?.id ?? null);
  const [messages, setMessages] = useState<AgentMessageView[]>(initial?.messages ?? []);
  const [actions, setActions] = useState<Record<string, AgentAction>>(Object.fromEntries((initial?.actions ?? []).map((a) => [a.id, a])));
  const [live, setLive] = useState<{ q: string; text: string; tool: string | null; actions: string[]; files: number } | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Adjuntos: los archivos se quedan en el navegador (por número de adjunto) hasta que se confirma dónde archivarlos.
  const [pending, setPending] = useState<File[]>([]);
  const [files, setFiles] = useState<Map<number, File>>(new Map());
  const [over, setOver] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const busy = !!live;

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, live, error]);
  // Llega con una pregunta desde otra pantalla (p. ej. «¿por qué se ha rechazado este documento?»): se envía sola una vez.
  const asked = useRef(false);
  useEffect(() => {
    if (!ask || asked.current || initial) return;
    asked.current = true;
    window.history.replaceState(null, "", L("/panel/asistente"));
    void send(ask);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask]);
  useEffect(() => { const f = field.current; if (f) { f.style.height = "auto"; f.style.height = `${Math.min(220, f.scrollHeight)}px`; } }, [input]);

  function attach(list: FileList | File[]) {
    setError(null);
    const add: File[] = [];
    for (const f of [...list]) {
      const why = validateFile({ name: f.name, size: f.size, mime: f.type || "application/octet-stream" });
      if (why) { setError(tr(why, lang)); continue; }
      add.push(f);
    }
    setPending((xs) => {
      const next = [...xs, ...add];
      if (next.length > MAX_ATTACH) setError(t(`Puedes adjuntar hasta ${MAX_ATTACH} archivos por mensaje.`, `You can attach up to ${MAX_ATTACH} files per message.`));
      return next.slice(0, MAX_ATTACH);
    });
    field.current?.focus();
  }

  async function send(q: string) {
    setError(null); setInput("");
    const sending = pending;
    const meta = sending.map((f) => ({ name: f.name, mime: f.type || "application/octet-stream", size: f.size }));
    setPending([]);
    let state = { q, text: "", tool: null as string | null, actions: [] as string[], files: sending.length };
    setLive(state);
    let atts: Attachment[] = [];
    try {
      const res = await fetch("/api/panel/agente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, message: q, ...(meta.length ? { attachments: meta } : {}) }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? t("No he podido responder.", "I couldn't answer."));
      const first = Number(res.headers.get("X-Attach-Start") ?? "1");
      atts = meta.map((x, i) => ({ ...x, n: first + i }));
      if (atts.length) setFiles((m) => { const n = new Map(m); atts.forEach((x, i) => n.set(x.n, sending[i])); return n; });
      const id = res.headers.get("X-Chat-Id");
      if (id && id !== chatId) { setChatId(id); if (location.pathname === L("/panel/asistente")) window.history.replaceState(null, "", L(`/panel/asistente?c=${id}`)); }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let buf = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as { t: string; d?: string; action?: AgentAction };
          if (ev.t === "text") state = { ...state, text: state.text + (ev.d ?? ""), tool: null };
          else if (ev.t === "tool") state = { ...state, tool: ev.d ? (lang === "en" ? TOOL_EN[ev.d] ?? ev.d : ev.d) : null };
          else if (ev.t === "action" && ev.action) { const a = ev.action; setActions((m) => ({ ...m, [a.id]: a })); state = { ...state, actions: [...state.actions, a.id] }; }
          setLive(state);
        }
      }
      const at = new Date().toISOString();
      setMessages((m) => [...m, { role: "user", text: q, at, ...(atts.length ? { attachments: atts } : {}) }, { role: "assistant", text: state.text.trim(), at, actions: state.actions }]);
    } catch (e) {
      setError(e instanceof Error ? tr(e.message, lang) : String(e));
      setInput(q);
      if (!atts.length) setPending(sending);
    } finally {
      setLive(null);
      setTimeout(() => field.current?.focus(), 30);
    }
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const q = input.trim() || (pending.length ? t("Archiva estos archivos en su inmueble.", "File these attachments in their property.") : "");
    if (q && !busy) send(q);
  }

  const onActionChange = (a: AgentAction, message?: { text: string; at: string } | null) => {
    setActions((m) => ({ ...m, [a.id]: a }));
    if (message) setTimeout(() => setMessages((m) => [...m, { role: "assistant", text: message.text, at: message.at }]), 0);
    if (a.status === "hecha" || a.status === "descartada") setMessages((m) => [...m, { role: "user", note: true, at: new Date().toISOString(), text: a.status === "hecha" ? `${t("Guardado", "Saved")}: ${(lang === "en" ? ACTION_TITLE_EN : ACTION_TITLE)[a.type].toLowerCase()}` : `${t("Descartado", "Discarded")}: ${(lang === "en" ? ACTION_TITLE_EN : ACTION_TITLE)[a.type].toLowerCase()}` }]);
  };
  const cards = (ids?: string[]) => chatId && ids?.length ? <div className="ag-cards">{ids.map((id) => actions[id] && <ActionCard key={id} chatId={chatId} a={actions[id]} onChange={onActionChange} files={files} />)}</div> : null;

  return (
    <div className={`as-stage${over ? " ag-drop" : ""}`}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setOver(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setOver(false); }}
      onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); setOver(false); attach(e.dataTransfer.files); } }}>
      <div className="as-scroll" aria-live="polite">
        <div className="as-thread">
          {!messages.length && !live && (
            <>
              <Bubble who="bot" wide>
                <p><b>{t("Soy el agente de IA de tu agencia.", "I'm your agency's AI agent.")}</b> {t("Trabajo con lo que tenéis registrado en Urbalens y preparo las altas para que tú las confirmes: nada se guarda sin tu clic.", "I work with what you have recorded in Urbalens and prepare new records for you to confirm: nothing is saved without your click.")}</p>
                <ul className="ag-caps">{CAPABILITIES(t).map(([h, d]) => <li key={h}><b>{h}</b>: {d}</li>)}</ul>
              </Bubble>
              <div className="as-chips">{starters.map((x) => <button key={x} type="button" onClick={() => (x.endsWith("…") ? (setInput(x.replace(/…$/, "")), field.current?.focus()) : send(x))}>{x}</button>)}</div>
            </>
          )}
          {messages.map((m, i) => m.note
            ? <div key={i} className="ag-note">{agentText(m.text, lang).replace(/^\[Nota del sistema\]\s*/, "")}</div>
            : m.role === "user" ? <Bubble key={i} who="user"><p style={{ whiteSpace: "pre-wrap" }}>{m.text}</p>{!!m.attachments?.length && <AttachList items={m.attachments.map((x) => ({ key: String(x.n), name: x.name, n: x.n }))} />}</Bubble>
            : <Bubble key={i} who="bot" wide={!!m.actions?.length}>{m.text ? <RichText text={m.text} /> : null}{cards(m.actions)}</Bubble>)}
          {live && (
            <>
              <Bubble who="user"><p style={{ whiteSpace: "pre-wrap" }}>{live.q}</p>{live.files > 0 && <p className="ag-att-n">{t(`${live.files} adjunto${live.files === 1 ? "" : "s"}`, `${live.files} attachment${live.files === 1 ? "" : "s"}`)}</p>}</Bubble>
              <Bubble who="bot" wide={!!live.actions.length}>
                {live.text ? <RichText text={live.text} /> : null}
                {live.tool && <p className="ag-tool"><Typing /> {live.tool}…</p>}
                {!live.text && !live.tool && <Typing />}
                {cards(live.actions)}
              </Bubble>
            </>
          )}
          {error && <div className="as-msg bot"><div className="as-error" role="alert">{error}</div></div>}
          <div ref={end} />
        </div>
      </div>
      {!!pending.length && (
        <div className="ag-pending">
          <AttachList items={pending.map((f, i) => ({ key: `${f.name}-${i}`, name: f.name }))} onRemove={(i) => setPending((xs) => xs.filter((_, k) => k !== i))} />
          <span className="muted">{t("Dime de qué inmueble son y los archivo en su expediente. No se sube nada hasta que confirmes.", "Tell me which property they belong to and I'll file them. Nothing is uploaded until you confirm.")}</span>
        </div>
      )}
      <form className="as-composer" onSubmit={submit}>
        <input ref={picker} type="file" multiple hidden accept="image/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx" onChange={(e) => { if (e.target.files?.length) attach(e.target.files); e.target.value = ""; }} />
        <button type="button" className="ag-clip" aria-label={t("Adjuntar archivos", "Attach files")} title={t("Adjuntar fotos, vídeos o documentos", "Attach photos, videos or documents")} disabled={busy} onClick={() => picker.current?.click()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m21.4 11.6-8.5 8.5a5.5 5.5 0 0 1-7.8-7.8l8.5-8.5a3.7 3.7 0 0 1 5.2 5.2l-8.5 8.5a1.8 1.8 0 0 1-2.6-2.6l7.8-7.8" /></svg>
        </button>
        <textarea ref={field} rows={1} value={input} onChange={(e) => setInput(e.target.value)} placeholder={t("Pregunta, pide la analítica o pega una solicitud que te ha llegado…", "Ask, request analytics or paste an enquiry you've received…")} aria-label={t("Mensaje para el agente", "Message for the agent")}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} disabled={busy} />
        <button type="submit" className="as-send" aria-label={t("Enviar", "Send")} disabled={busy || (!input.trim() && !pending.length)}><Send /></button>
      </form>
      <p className="as-disc">{t("El agente prepara; tú confirmas. Información con fuente, no asesoramiento jurídico.", "The agent prepares; you confirm. Sourced information, not legal advice.")}</p>
    </div>
  );
}

/** Lista de adjuntos (en el mensaje enviado o pendientes de enviar). */
function AttachList({ items, onRemove }: { items: { key: string; name: string; n?: number }[]; onRemove?: (i: number) => void }) {
  const t = useT();
  return (
    <ul className="ag-atts">{items.map((x, i) => (
      <li key={x.key}>{x.n ? <span className="muted">#{x.n}</span> : null}<span className="ag-att-name" title={x.name}>{x.name}</span>
        {onRemove && <button type="button" aria-label={t(`Quitar ${x.name}`, `Remove ${x.name}`)} onClick={() => onRemove(i)}>×</button>}
      </li>
    ))}</ul>
  );
}

"use client";
import Link from "@/i18n/Link";
import { useEffect, useRef, useState } from "react";
import { Bubble, RichText, Send, Typing } from "./Assistant";
import { ACTION_TITLE, type AgentAction, type ActionType } from "@/lib/agency/agent-core";
import "./assistant.css";

export type AgentMessageView = { role: "user" | "assistant"; text: string; at: string; actions?: string[]; note?: boolean };
export type AgentChatView = { id: string; messages: AgentMessageView[]; actions: AgentAction[] };

/* ------------------------------ Campos editables de cada propuesta ------------------------------ */

type Field = { path: string; label: string; kind: "text" | "textarea" | "number" | "select" | "roles" | "datetime"; options?: [string, string][] };
const LEAD_KIND: [string, string][] = [["comprador", "Comprar"], ["inquilino", "Alquilar"], ["propietario", "Captación (vende o alquila)"]];
const STAGES: [string, string][] = [["nuevo", "Nuevo"], ["contactado", "Contactado"], ["visita", "Visita"], ["oferta", "Oferta"], ["ganado", "Ganado"], ["perdido", "Perdido"]];
const ACT: [string, string][] = [["nota", "Nota"], ["llamada", "Llamada"], ["email", "Correo"], ["whatsapp", "WhatsApp"], ["visita", "Visita (agenda)"], ["tarea", "Tarea (agenda)"]];
const CANAL: [string, string][] = [["", "—"], ["email", "Correo"], ["whatsapp", "WhatsApp"], ["llamada", "Llamada"], ["portal", "Portal"], ["web", "Web"], ["otro", "Otro"]];
const ROLES: [string, string][] = [["comprador", "Comprador"], ["inquilino", "Inquilino"], ["propietario", "Propietario"], ["avalista", "Avalista"], ["administrador", "Administrador"], ["otro", "Otro"]];

const contactFields = (pre: string): Field[] => [
  { path: `${pre}nombre`, label: "Nombre", kind: "text" },
  { path: `${pre}telefono`, label: "Teléfono", kind: "text" },
  { path: `${pre}email`, label: "Email", kind: "text" },
  { path: `${pre}roles`, label: "Roles", kind: "roles" },
  { path: `${pre}notas`, label: "Notas", kind: "textarea" },
];
const leadFields = (pre: string): Field[] => [
  { path: `${pre}tipo`, label: "Tipo", kind: "select", options: LEAD_KIND },
  { path: `${pre}presupuesto`, label: "Presupuesto (€)", kind: "number" },
  { path: `${pre}zona`, label: "Zona", kind: "text" },
  { path: `${pre}necesidades`, label: "Qué busca", kind: "textarea" },
];

function fieldsFor(a: AgentAction): Field[] {
  switch (a.type) {
    case "proponer_contacto": return contactFields("");
    case "proponer_oportunidad": return leadFields("");
    case "registrar_solicitud": return [
      ...(a.input.contacto_nuevo ? contactFields("contacto_nuevo.") : []),
      ...(a.input.oportunidad ? leadFields("oportunidad.") : []),
      { path: "canal", label: "Canal", kind: "select", options: CANAL },
      { path: "nota", label: "Nota para la actividad", kind: "textarea" },
    ];
    case "mover_oportunidad": return [{ path: "etapa", label: "Etapa", kind: "select", options: STAGES }, { path: "motivo", label: "Motivo (si se pierde)", kind: "text" }];
    case "proponer_nota": return [{ path: "tipo", label: "Tipo", kind: "select", options: ACT }, { path: "texto", label: "Texto", kind: "textarea" }, { path: "fecha", label: "Fecha y hora (agenda)", kind: "datetime" }];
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
  if (Array.isArray(o)) return o;
  if (o && typeof o === "object") return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== "" && v !== undefined).map(([k, v]) => [k, clean(v)]));
  return o;
}

function ActionCard({ chatId, a, onChange }: { chatId: string; a: AgentAction; onChange: (a: AgentAction) => void }) {
  const [draft, setDraft] = useState<Record<string, unknown>>(a.input);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const open = a.status === "pendiente" || a.status === "error";

  async function decide(decision: "confirmar" | "descartar", extra: { force?: boolean; use_contact_id?: string } = {}) {
    setBusy(true); setErr(null);
    try {
      const res = await fetch(`/api/panel/agente/${chatId}/acciones`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action_id: a.id, decision, input: clean(draft), ...extra }) });
      const j = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(j.error ?? "No se pudo guardar.");
      onChange(j.action);
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  const linked: { label: string; href: string }[] = [];
  const cid = (a.input.contacto_id as string | undefined) ?? undefined;
  if (cid) linked.push({ label: "Contacto vinculado", href: `/panel/contactos/${cid}` });
  if (a.input.inmueble_id || (a.input.oportunidad as Record<string, unknown> | undefined)?.inmueble_id) linked.push({ label: "Inmueble vinculado", href: `/panel/inmuebles/${a.input.inmueble_id ?? (a.input.oportunidad as Record<string, unknown>).inmueble_id}` });
  if (a.type === "mover_oportunidad" || a.input.oportunidad_id) linked.push({ label: "Oportunidad", href: "/panel/leads" });

  return (
    <div className={`ag-card ${a.status}`}>
      <div className="ag-card-h">
        <b>{ACTION_TITLE[a.type as ActionType]}</b>
        <span className={`chip ${a.status === "hecha" ? "ok" : a.status === "descartada" ? "" : a.status === "error" ? "no" : "warn"}`}><i />{a.status === "hecha" ? "Guardado" : a.status === "descartada" ? "Descartado" : a.status === "error" ? "Error" : "Pendiente de confirmar"}</span>
      </div>
      {!!linked.length && <div className="ag-links">{linked.map((l) => <Link key={l.label} href={l.href}>{l.label}</Link>)}</div>}
      {open ? (
        <div className="ag-fields">
          {fieldsFor(a).map((f) => {
            const v = get(draft, f.path);
            const id = `${a.id}-${f.path}`;
            if (f.kind === "roles") {
              const cur = (v as string[] | undefined) ?? [];
              return <fieldset key={f.path} className="ag-roles"><legend>{f.label}</legend>{ROLES.map(([k, n]) => <label key={k}><input type="checkbox" checked={cur.includes(k)} onChange={(e) => setDraft((d) => set(d, f.path, e.target.checked ? [...cur, k] : cur.filter((x) => x !== k)))} />{n}</label>)}</fieldset>;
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
      ) : a.result?.text ? <p className="ag-result">{a.status === "hecha" ? "Hecho: " : ""}{a.result.text}.</p> : null}
      {a.result?.links && a.status === "hecha" && <div className="ag-links">{a.result.links.map((l) => <Link key={l.href + l.label} href={l.href}>{l.label} →</Link>)}</div>}
      {open && a.result?.duplicates?.length ? (
        <div className="ag-dups"><p>{a.result.text}</p>{a.result.duplicates.map((d) => <button key={d.id} type="button" className="btn ghost" disabled={busy} onClick={() => decide("confirmar", { use_contact_id: d.id })}>Usar «{d.full_name}»</button>)}<button type="button" className="as-link" disabled={busy} onClick={() => decide("confirmar", { force: true })}>Crear otro igualmente</button></div>
      ) : open && a.result?.text ? <p className="ag-err" role="alert">{a.result.text}</p> : null}
      {open && (
        <div className="ag-actions">
          <button type="button" className="btn acc" disabled={busy} onClick={() => decide("confirmar")}>{busy ? "Guardando…" : "Confirmar"}</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => decide("descartar")}>Descartar</button>
        </div>
      )}
      {err && <p className="ag-err" role="alert">{err}</p>}
    </div>
  );
}

/* ------------------------------ Conversación ------------------------------ */

const CAPABILITIES = [
  ["Pega una solicitud", "un correo, WhatsApp o mensaje de portal, y preparo el contacto, la oportunidad y la nota."],
  ["Pregunta por tu CRM", "«¿quién busca cerca de la playa?», «¿qué oportunidades están paradas?»."],
  ["Pide la analítica", "embudo, tasa de cierre, clientes nuevos o el trabajo de la IA."],
  ["Consulta una vivienda", "con su dirección: la busco en el Catastro y preparo el informe."],
];

export function AgentChat({ initial, starters }: { initial: AgentChatView | null; starters: string[] }) {
  const [chatId, setChatId] = useState<string | null>(initial?.id ?? null);
  const [messages, setMessages] = useState<AgentMessageView[]>(initial?.messages ?? []);
  const [actions, setActions] = useState<Record<string, AgentAction>>(Object.fromEntries((initial?.actions ?? []).map((a) => [a.id, a])));
  const [live, setLive] = useState<{ q: string; text: string; tool: string | null; actions: string[] } | null>(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const busy = !!live;

  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [messages, live, error]);
  useEffect(() => { const f = field.current; if (f) { f.style.height = "auto"; f.style.height = `${Math.min(220, f.scrollHeight)}px`; } }, [input]);

  async function send(q: string) {
    setError(null); setInput("");
    let state = { q, text: "", tool: null as string | null, actions: [] as string[] };
    setLive(state);
    try {
      const res = await fetch("/api/panel/agente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ chat_id: chatId, message: q }) });
      if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? "No he podido responder.");
      const id = res.headers.get("X-Chat-Id");
      if (id && id !== chatId) { setChatId(id); if (location.pathname === "/panel/asistente") window.history.replaceState(null, "", `/panel/asistente?c=${id}`); }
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
          else if (ev.t === "tool") state = { ...state, tool: ev.d ?? null };
          else if (ev.t === "action" && ev.action) { const a = ev.action; setActions((m) => ({ ...m, [a.id]: a })); state = { ...state, actions: [...state.actions, a.id] }; }
          setLive(state);
        }
      }
      const at = new Date().toISOString();
      setMessages((m) => [...m, { role: "user", text: q, at }, { role: "assistant", text: state.text.trim(), at, actions: state.actions }]);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setInput(q);
    } finally {
      setLive(null);
      setTimeout(() => field.current?.focus(), 30);
    }
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    const q = input.trim();
    if (q && !busy) send(q);
  }

  const onActionChange = (a: AgentAction) => {
    setActions((m) => ({ ...m, [a.id]: a }));
    if (a.status === "hecha" || a.status === "descartada") setMessages((m) => [...m, { role: "user", note: true, at: new Date().toISOString(), text: a.status === "hecha" ? `Guardado: ${ACTION_TITLE[a.type].toLowerCase()}` : `Descartado: ${ACTION_TITLE[a.type].toLowerCase()}` }]);
  };
  const cards = (ids?: string[]) => chatId && ids?.length ? <div className="ag-cards">{ids.map((id) => actions[id] && <ActionCard key={id} chatId={chatId} a={actions[id]} onChange={onActionChange} />)}</div> : null;

  return (
    <div className="as-stage">
      <div className="as-scroll" aria-live="polite">
        <div className="as-thread">
          {!messages.length && !live && (
            <>
              <Bubble who="bot" wide>
                <p><b>Soy el agente de IA de tu agencia.</b> Trabajo con lo que tenéis registrado en Urbalens y preparo las altas para que tú las confirmes: nada se guarda sin tu clic.</p>
                <ul className="ag-caps">{CAPABILITIES.map(([t, d]) => <li key={t}><b>{t}</b>: {d}</li>)}</ul>
              </Bubble>
              <div className="as-chips">{starters.map((x) => <button key={x} type="button" onClick={() => (x.endsWith("…") ? (setInput(x.replace(/…$/, "")), field.current?.focus()) : send(x))}>{x}</button>)}</div>
            </>
          )}
          {messages.map((m, i) => m.note
            ? <div key={i} className="ag-note">{m.text.replace(/^\[Nota del sistema\]\s*/, "")}</div>
            : m.role === "user" ? <Bubble key={i} who="user"><p style={{ whiteSpace: "pre-wrap" }}>{m.text}</p></Bubble>
            : <Bubble key={i} who="bot" wide={!!m.actions?.length}>{m.text ? <RichText text={m.text} /> : null}{cards(m.actions)}</Bubble>)}
          {live && (
            <>
              <Bubble who="user"><p style={{ whiteSpace: "pre-wrap" }}>{live.q}</p></Bubble>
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
      <form className="as-composer" onSubmit={submit}>
        <textarea ref={field} rows={1} value={input} onChange={(e) => setInput(e.target.value)} placeholder="Pregunta, pide la analítica o pega una solicitud que te ha llegado…" aria-label="Mensaje para el agente"
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }} disabled={busy} />
        <button type="submit" className="as-send" aria-label="Enviar" disabled={busy || !input.trim()}><Send /></button>
      </form>
      <p className="as-disc">El agente prepara; tú confirmas. Información con fuente, no asesoramiento jurídico.</p>
    </div>
  );
}

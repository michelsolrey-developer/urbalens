"use client";
import { useState } from "react";
import { useLRouter as useRouter } from "@/i18n/client";
import type { Listing, ListingLang } from "@/lib/agency/automations";

const LANGS: [ListingLang, string][] = [["es", "Castellano"], ["ca", "Català"], ["en", "English"]];

async function call<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Algo ha fallado. Vuelve a intentarlo.");
  return json as T;
}

function Copy({ text, label = "Copiar" }: { text: string; label?: string }) {
  const [ok, setOk] = useState(false);
  return <button type="button" className="btn ghost" style={{ padding: "6px 10px" }} onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* sin permiso */ } }}>{ok ? "Copiado" : label}</button>;
}

/** Agente de anuncios: genera, el agente revisa, edita y aprueba. */
export function ListingPanel({ assetId, initial, hasReport }: { assetId: string; initial: Listing | null; hasReport: boolean }) {
  const router = useRouter();
  const [l, setL] = useState<Listing | null>(initial);
  const [lang, setLang] = useState<ListingLang>("es");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"gen" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy("gen"); setError(null);
    try { const r = await call<{ listing: Listing }>(`/api/panel/inmuebles/${assetId}/anuncio`, "POST", { notes }); setL(r.listing); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  }
  async function save(approve: boolean) {
    if (!l) return;
    setBusy("save"); setError(null);
    try { const r = await call<{ listing: Listing }>(`/api/panel/inmuebles/${assetId}/anuncio`, "PATCH", { es: l.es, ca: l.ca, en: l.en, approve }); setL(r.listing); router.refresh(); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(null); }
  }
  const edit = (k: "title" | "description", v: string) => l && setL({ ...l, [lang]: { ...l[lang], [k]: v }, approved_at: null });

  return (
    <section className="card auto-card">
      <div className="auto-head">
        <div><div className="eyebrow">Agente de anuncios · IA</div><h2>Anuncio</h2></div>
        {l?.approved_at ? <span className="chip ok"><i />Aprobado</span> : l ? <span className="chip warn"><i />Pendiente de aprobar</span> : null}
      </div>
      {!hasReport ? <p className="muted" style={{ margin: 0 }}>Se podrá preparar cuando el informe del inmueble esté listo.</p> : !l ? (
        <>
          <p className="muted" style={{ margin: 0 }}>Título, descripción en castellano, catalán e inglés y ficha técnica con datos verificados. Tú lo revisas y lo apruebas.</p>
          <textarea className="input txt" rows={3} placeholder="Opcional: lo que el agente debe saber y no consta en el expediente (reformado en 2023, exterior, con terraza de 10 m²…)" value={notes} onChange={(e) => setNotes(e.target.value)} />
          <button className="btn acc" type="button" disabled={!!busy} onClick={generate}>{busy === "gen" ? "Redactando…" : "Preparar anuncio"}</button>
        </>
      ) : (
        <>
          {!!l.warnings.length && <ul className="issues" style={{ fontSize: 13.5 }}>{l.warnings.map((w) => <li key={w}><span className="dot amber" /><span>{w}</span></li>)}</ul>}
          <div className="auto-tabs" role="tablist">{LANGS.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={lang === k} onClick={() => setLang(k)}>{n}</button>)}</div>
          <label className="field">Título<input className="input" value={l[lang].title} onChange={(e) => edit("title", e.target.value)} maxLength={120} /></label>
          <label className="field">Descripción<textarea className="input txt" rows={9} value={l[lang].description} onChange={(e) => edit("description", e.target.value)} /></label>
          {!!l.facts.length && (
            <details><summary style={{ cursor: "pointer", fontSize: 13.5 }}>Ficha técnica ({l.facts.length} datos con fuente)</summary>
              <ul className="doclist" style={{ marginTop: 8 }}>{l.facts.map((f) => <li key={f.label}><span>{f.label}</span><span><b>{f.value}</b> <span className="muted" style={{ fontSize: 12 }}>· {f.source}</span></span></li>)}</ul>
            </details>
          )}
          <div className="auto-actions">
            <button className="btn acc" type="button" disabled={!!busy} onClick={() => save(true)}>{busy === "save" ? "Guardando…" : l.approved_at ? "Guardar cambios y aprobar" : "Aprobar anuncio"}</button>
            <Copy text={`${l[lang].title}\n\n${l[lang].description}`} label="Copiar este idioma" />
            <button className="as-link" type="button" disabled={!!busy} onClick={generate}>{busy === "gen" ? "Redactando…" : "Volver a generar"}</button>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Generado el {new Date(l.generated_at).toLocaleString("es-ES")}{l.approved_at ? ` · aprobado el ${new Date(l.approved_at).toLocaleString("es-ES")}` : ""}. La publicación en portales llegará con su integración.</p>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

type Req = { audience: "propietario" | "administrador"; title: string; message: string; items: number; email: string | null; phone: string | null; subject: string; link: string | null; expires: string | null; uploads: number; contactId: string | null };

/** Petición de documentación: al propietario y al administrador de fincas, con su enlace de subida. */
export function DocRequestPanel({ assetId, requests, createLink }: { assetId: string; requests: Req[]; createLink: (fd: FormData) => Promise<void> }) {
  const visible = requests.filter((r) => r.items > 0);
  const [tab, setTab] = useState(visible[0]?.audience ?? "propietario");
  const r = visible.find((x) => x.audience === tab) ?? visible[0];
  const [texts, setTexts] = useState<Record<string, string>>({});
  if (!r) return null;
  const text = texts[r.audience] ?? r.message;
  const wa = `https://wa.me/${(() => { const d = (r.phone ?? "").replace(/[^\d]/g, ""); return d.length === 9 ? `34${d}` : d; })()}?text=${encodeURIComponent(text)}`;
  const mail = `mailto:${encodeURIComponent(r.email ?? "")}?subject=${encodeURIComponent(r.subject)}&body=${encodeURIComponent(text)}`;
  return (
    <section className="card auto-card">
      <div className="auto-head"><div><div className="eyebrow">Agente de documentación · automático</div><h2>Pedir lo que falta</h2></div><span className="chip warn"><i />{visible.reduce((n, x) => n + x.items, 0)} pendiente{visible.reduce((n, x) => n + x.items, 0) === 1 ? "" : "s"}</span></div>
      {visible.length > 1 && <div className="auto-tabs" role="tablist">{visible.map((x) => <button key={x.audience} type="button" role="tab" aria-selected={tab === x.audience} onClick={() => setTab(x.audience)}>{x.title} ({x.items})</button>)}</div>}
      <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Lo que consta en registros oficiales ya está verificado. Esto solo lo tiene {r.audience === "propietario" ? "el propietario" : "el administrador de fincas"}: con el enlace lo sube desde el móvil y la IA lo añade al expediente.</p>
      {r.link ? (
        <p style={{ margin: 0, fontSize: 13 }}>Enlace de subida activo hasta el {r.expires ? new Date(r.expires).toLocaleDateString("es-ES") : "—"} · {r.uploads} archivo{r.uploads === 1 ? "" : "s"} recibido{r.uploads === 1 ? "" : "s"}.</p>
      ) : (
        <form action={createLink}><input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="audience" value={r.audience} />{r.contactId && <input type="hidden" name="contact_id" value={r.contactId} />}<button className="btn ghost" type="submit">Crear enlace de subida y añadirlo al mensaje</button></form>
      )}
      <textarea className="input txt" rows={10} value={text} onChange={(e) => setTexts((t) => ({ ...t, [r.audience]: e.target.value }))} />
      <div className="auto-actions">
        <a className="btn acc" href={mail}>Enviar por correo</a>
        <a className="btn ghost" href={wa} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
        <Copy text={text} />
        {r.link && <form action={createLink}><input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="audience" value={r.audience} /><button className="as-link" type="submit">Renovar enlace</button></form>}
      </div>
      {!r.email && !r.phone && <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Vincula {r.audience === "propietario" ? "al propietario" : "al administrador de fincas"} en «Contactos del inmueble» para rellenar su correo y teléfono.</p>}
    </section>
  );
}

/** Borrador de respuesta a una persona interesada. */
export function ReplyPanel({ assetId }: { assetId: string }) {
  const [msg, setMsg] = useState("");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    try { const r = await call<{ text: string }>(`/api/panel/inmuebles/${assetId}/respuesta`, "POST", { message: msg }); setOut(r.text); }
    catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }
  return (
    <section className="card auto-card">
      <div className="auto-head"><div><div className="eyebrow">Interesados · IA</div><h2>Responder a un interesado</h2></div></div>
      <textarea className="input txt" rows={4} placeholder="Pega aquí el mensaje que te ha llegado del portal, del correo o de WhatsApp…" value={msg} onChange={(e) => setMsg(e.target.value)} />
      <button className="btn acc" type="button" disabled={busy || msg.trim().length < 5} onClick={go}>{busy ? "Redactando…" : "Redactar respuesta"}</button>
      {out && (
        <>
          <textarea className="input txt" rows={8} value={out} onChange={(e) => setOut(e.target.value)} aria-label="Respuesta propuesta" />
          <div className="auto-actions"><Copy text={out} label="Copiar respuesta" /></div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

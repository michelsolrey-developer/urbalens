"use client";
import { useState } from "react";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { locale } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import type { Listing, ListingLang } from "@/lib/agency/automations";

const LANGS: [ListingLang, string][] = [["es", "Castellano"], ["ca", "Català"], ["en", "English"]];

async function call<T>(url: string, method: string, body?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error ?? "Algo ha fallado. Vuelve a intentarlo.");
  return json as T;
}

function Copy({ text, label }: { text: string; label?: string }) {
  const t = useT();
  const [ok, setOk] = useState(false);
  return <button type="button" className="btn ghost" style={{ padding: "6px 10px" }} onClick={async () => { try { await navigator.clipboard.writeText(text); setOk(true); setTimeout(() => setOk(false), 1600); } catch { /* sin permiso */ } }}>{ok ? t("Copiado", "Copied") : label ?? t("Copiar", "Copy")}</button>;
}

/** Agente de anuncios: genera, el agente revisa, edita y aprueba. */
export function ListingPanel({ assetId, initial, hasReport }: { assetId: string; initial: Listing | null; hasReport: boolean }) {
  const router = useRouter();
  const t = useT();
  const ui = useLang();
  const loc = locale(ui);
  const [l, setL] = useState<Listing | null>(initial);
  const [lang, setLang] = useState<ListingLang>("es");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState<"gen" | "save" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generate() {
    setBusy("gen"); setError(null);
    try { const r = await call<{ listing: Listing }>(`/api/panel/inmuebles/${assetId}/anuncio`, "POST", { notes }); setL(r.listing); }
    catch (e) { setError(e instanceof Error ? tr(e.message, ui) : String(e)); }
    finally { setBusy(null); }
  }
  async function save(approve: boolean) {
    if (!l) return;
    setBusy("save"); setError(null);
    try { const r = await call<{ listing: Listing }>(`/api/panel/inmuebles/${assetId}/anuncio`, "PATCH", { es: l.es, ca: l.ca, en: l.en, approve }); setL(r.listing); router.refresh(); }
    catch (e) { setError(e instanceof Error ? tr(e.message, ui) : String(e)); }
    finally { setBusy(null); }
  }
  const edit = (k: "title" | "description", v: string) => l && setL({ ...l, [lang]: { ...l[lang], [k]: v }, approved_at: null });

  return (
    <section className="card auto-card">
      <div className="auto-head">
        <div><div className="eyebrow">{t("Agente de anuncios · IA", "Listings agent · AI")}</div><h2>{t("Anuncio", "Listing")}</h2></div>
        {l?.approved_at ? <span className="chip ok"><i />{t("Aprobado", "Approved")}</span> : l ? <span className="chip warn"><i />{t("Pendiente de aprobar", "Awaiting approval")}</span> : null}
      </div>
      {!hasReport ? <p className="muted" style={{ margin: 0 }}>{t("Se podrá preparar cuando el informe del inmueble esté listo.", "It can be prepared once the property report is ready.")}</p> : !l ? (
        <>
          <p className="muted" style={{ margin: 0 }}>{t("Título, descripción en castellano, catalán e inglés y ficha técnica con datos verificados. Tú lo revisas y lo apruebas.", "Title, description in Spanish, Catalan and English, and a fact sheet with verified data. You review and approve it.")}</p>
          <textarea className="input txt" rows={3} placeholder={t("Opcional: lo que el agente debe saber y no consta en el expediente (reformado en 2023, exterior, con terraza de 10 m²…)", "Optional: what the agent should know that isn't in the file (renovated in 2023, exterior-facing, 10 m² terrace…)")} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <button className="btn acc" type="button" disabled={!!busy} onClick={generate}>{busy === "gen" ? t("Redactando…", "Writing…") : t("Preparar anuncio", "Prepare listing")}</button>
        </>
      ) : (
        <>
          {!!l.warnings.length && <ul className="issues t-14">{l.warnings.map((w) => <li key={w}><span className="dot amber" /><span>{w}</span></li>)}</ul>}
          <div className="auto-tabs" role="tablist">{LANGS.map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={lang === k} onClick={() => setLang(k)}>{n}</button>)}</div>
          <label className="field">{t("Título", "Title")}<input className="input" value={l[lang].title} onChange={(e) => edit("title", e.target.value)} maxLength={120} /></label>
          <label className="field">{t("Descripción", "Description")}<textarea className="input txt" rows={9} value={l[lang].description} onChange={(e) => edit("description", e.target.value)} /></label>
          {!!l.facts.length && (
            <details><summary style={{ cursor: "pointer", fontSize: 14 }}>{t(`Ficha técnica (${l.facts.length} datos con fuente)`, `Fact sheet (${l.facts.length} sourced facts)`)}</summary>
              <ul className="doclist" style={{ marginTop: 8 }}>{l.facts.map((f) => <li key={f.label}><span>{f.label}</span><span><b>{f.value}</b> <span className="muted t-12">· {f.source}</span></span></li>)}</ul>
            </details>
          )}
          <div className="auto-actions">
            <button className="btn acc" type="button" disabled={!!busy} onClick={() => save(true)}>{busy === "save" ? t("Guardando…", "Saving…") : l.approved_at ? t("Guardar cambios y aprobar", "Save changes and approve") : t("Aprobar anuncio", "Approve listing")}</button>
            <Copy text={`${l[lang].title}\n\n${l[lang].description}`} label={t("Copiar este idioma", "Copy this language")} />
            <button className="as-link" type="button" disabled={!!busy} onClick={generate}>{busy === "gen" ? t("Redactando…", "Writing…") : t("Volver a generar", "Regenerate")}</button>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Generado el", "Generated on")} {new Date(l.generated_at).toLocaleString(loc)}{l.approved_at ? ` · ${t("aprobado el", "approved on")} ${new Date(l.approved_at).toLocaleString(loc)}` : ""}. {t("Para publicarlo, marca «Publicar en portales» más abajo.", "To publish it, tick «Publish on portals» below.")}</p>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

type Req = { audience: "propietario" | "administrador"; title: string; message: string; items: number; email: string | null; phone: string | null; subject: string; link: string | null; expires: string | null; uploads: number; contactId: string | null };

/** Petición de documentación: al propietario y al administrador de fincas, con su enlace de subida. */
export function DocRequestPanel({ assetId, requests, createLink }: { assetId: string; requests: Req[]; createLink: (fd: FormData) => Promise<void> }) {
  const t = useT();
  const loc = locale(useLang());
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
      <div className="auto-head"><div><div className="eyebrow">{t("Agente de documentación · automático", "Documents agent · automatic")}</div><h2>{t("Pedir lo que falta", "Request what's missing")}</h2></div><span className="chip warn"><i />{visible.reduce((n, x) => n + x.items, 0)} {t(`pendiente${visible.reduce((n, x) => n + x.items, 0) === 1 ? "" : "s"}`, "pending")}</span></div>
      {visible.length > 1 && <div className="auto-tabs" role="tablist">{visible.map((x) => <button key={x.audience} type="button" role="tab" aria-selected={tab === x.audience} onClick={() => setTab(x.audience)}>{x.title} ({x.items})</button>)}</div>}
      <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("Lo que consta en registros oficiales ya está verificado. Esto solo lo tiene", "What is in official registries is already verified. Only")} {r.audience === "propietario" ? t("el propietario", "the owner") : t("el administrador de fincas", "the property manager")}{t(": con el enlace lo sube desde el móvil y la IA lo añade al expediente.", " has this: with the link they upload it from their phone and the AI adds it to the file.")}</p>
      {r.link ? (
        <p style={{ margin: 0, fontSize: 13 }}>{t("Enlace de subida activo hasta el", "Upload link active until")} {r.expires ? new Date(r.expires).toLocaleDateString(loc) : "—"} · {t(`${r.uploads} archivo${r.uploads === 1 ? "" : "s"} recibido${r.uploads === 1 ? "" : "s"}`, `${r.uploads} file${r.uploads === 1 ? "" : "s"} received`)}.</p>
      ) : (
        <form action={createLink}><input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="audience" value={r.audience} />{r.contactId && <input type="hidden" name="contact_id" value={r.contactId} />}<button className="btn ghost" type="submit">{t("Crear enlace de subida y añadirlo al mensaje", "Create upload link and add it to the message")}</button></form>
      )}
      <textarea className="input txt" rows={10} aria-label={t("Mensaje que se enviará", "Message to send")} value={text} onChange={(e) => setTexts((t) => ({ ...t, [r.audience]: e.target.value }))} />
      <div className="auto-actions">
        <a className="btn acc" href={mail}>{t("Enviar por correo", "Send by email")}</a>
        <a className="btn ghost" href={wa} target="_blank" rel="noreferrer">{t("Enviar por WhatsApp", "Send by WhatsApp")}</a>
        <Copy text={text} />
        {r.link && <form action={createLink}><input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="audience" value={r.audience} /><button className="as-link" type="submit">{t("Renovar enlace", "Renew link")}</button></form>}
      </div>
      {!r.email && !r.phone && <p className="muted" style={{ margin: 0, fontSize: 13 }}>{t("Vincula", "Link")} {r.audience === "propietario" ? t("al propietario", "the owner") : t("al administrador de fincas", "the property manager")} {t("en «Contactos del inmueble» para rellenar su correo y teléfono.", "in «Property contacts» to fill in their email and phone.")}</p>}
    </section>
  );
}

/** Borrador de respuesta a una persona interesada. */
export function ReplyPanel({ assetId }: { assetId: string }) {
  const t = useT();
  const ui = useLang();
  const [msg, setMsg] = useState("");
  const [out, setOut] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function go() {
    setBusy(true); setError(null);
    try { const r = await call<{ text: string }>(`/api/panel/inmuebles/${assetId}/respuesta`, "POST", { message: msg }); setOut(r.text); }
    catch (e) { setError(e instanceof Error ? tr(e.message, ui) : String(e)); }
    finally { setBusy(false); }
  }
  return (
    <section className="card auto-card">
      <div className="auto-head"><div><div className="eyebrow">{t("Interesados · IA", "Interested parties · AI")}</div><h2>{t("Responder a un interesado", "Reply to an interested party")}</h2></div></div>
      <textarea className="input txt" rows={4} placeholder={t("Pega aquí el mensaje que te ha llegado del portal, del correo o de WhatsApp…", "Paste the message you received from the portal, email or WhatsApp…")} value={msg} onChange={(e) => setMsg(e.target.value)} />
      <button className="btn acc" type="button" disabled={busy || msg.trim().length < 5} onClick={go}>{busy ? t("Redactando…", "Writing…") : t("Redactar respuesta", "Draft reply")}</button>
      {out && (
        <>
          <textarea className="input txt" rows={8} value={out} onChange={(e) => setOut(e.target.value)} aria-label={t("Respuesta propuesta", "Suggested reply")} />
          <div className="auto-actions"><Copy text={out} label={t("Copiar respuesta", "Copy reply")} /></div>
        </>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}

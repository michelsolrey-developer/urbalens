"use client";
import { useCallback, useEffect, useState } from "react";
import { useLang, useLRouter, useT } from "@/i18n/client";
import { tr, trUnit, trUse } from "@/i18n/dict";
import { assetOperation, bringsProperty, leadKind, visitBody, type Intake, type IntakeRole } from "@/lib/agency/intake-core";
import type { ContactMatch } from "@/lib/agency/intake";
import type { ContactHit } from "@/lib/agency/search";
import { useDictation } from "./useDictation";

type Unit = { ref: string; label: string; use: string | null; builtM2: number | null; yearBuilt: number | null };
type Found = { address: string; candidates: Unit[]; suggestedRef: string | null };
type Form = {
  contactId: string | null; name: string; phone: string; email: string; role: IntakeRole;
  withAsset: boolean; address: string; floor: string; door: string; operation: "venta" | "alquiler"; price: string; ref: string | null;
  withLead: boolean; leadKind: "propietario" | "comprador" | "inquilino"; budget: string; zone: string;
  withVisit: boolean; day: string; time: string; visitBody: string; note: string;
};

const EMPTY: Intake = { rol: null, operacion: null, nombre: null, telefono: null, email: null, direccion: null, planta: null, puerta: null, precio: null, presupuesto: null, zona: null, cita_fecha: null, cita_hora: null, nota: null };
const fmtRc = (rc: string) => (rc.length === 20 ? `${rc.slice(0, 7)} ${rc.slice(7, 14)} ${rc.slice(14, 18)} ${rc.slice(18)}` : rc);
/** «a», «a y b», «a, b y c» (o con «and» en inglés). */
const joinList = (xs: string[], en: boolean) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} ${en ? "and" : "y"} ${xs[xs.length - 1]}`;
const num = (s: string) => { const n = Number(s.replace(/[^\d]/g, "")); return n > 0 ? n : null; };

function toForm(d: Intake, match: ContactMatch | null): Form {
  const role = d.rol ?? "otro";
  const kind = leadKind(d.rol, d.operacion);
  return {
    contactId: match?.id ?? null, name: d.nombre ?? match?.full_name ?? "", phone: d.telefono ?? match?.phone ?? "", email: d.email ?? match?.email ?? "", role,
    withAsset: bringsProperty(d), address: d.direccion ?? "", floor: d.planta ?? "", door: d.puerta ?? "", operation: assetOperation(d), price: d.precio ? String(d.precio) : "", ref: null,
    withLead: !!kind, leadKind: kind ?? "comprador", budget: d.presupuesto ? String(d.presupuesto) : "", zone: d.zona ?? "",
    withVisit: !!d.cita_fecha, day: d.cita_fecha ?? "", time: d.cita_hora ?? "", visitBody: visitBody(d), note: d.nota ?? "",
  };
}

/** Alta rápida: lo que te acaban de contar, escrito o dictado, convertido en contacto, inmueble, oportunidad y visita. */
export function QuickIntake() {
  const t = useT();
  const lang = useLang();
  const router = useLRouter();
  const [step, setStep] = useState<"escribir" | "confirmar">("escribir");
  const [role, setRole] = useState<IntakeRole | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<ContactMatch | null>(null);
  const [suggest, setSuggest] = useState<ContactHit[]>([]);
  const [f, setF] = useState<Form>(toForm(EMPTY, null));
  const [found, setFound] = useState<Found | null>(null);
  const [locating, setLocating] = useState(false);
  const set = (p: Partial<Form>) => setF((x) => ({ ...x, ...p }));

  const addText = useCallback((s: string) => setText((x) => (x ? `${x.replace(/\s+$/, "")} ${s}` : s)), []);
  const dict = useDictation(lang, addText);

  async function understand() {
    if (dict.listening) dict.stop();
    setBusy(true); setError(null);
    try {
      const r = await fetch("/api/panel/nuevo", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text, role }) });
      const j = await r.json();
      if (!r.ok) throw new Error(tr(j.error, lang));
      const form = toForm(j.draft, j.contact);
      setPicked(j.contact); setSuggest([]); setF(form); setFound(null); setStep("confirmar");
      // Con una dirección, se busca en el Catastro sin que el agente tenga que pedirlo.
      if (form.withAsset && form.address) void locate(form);
    } catch (e) { setError(e instanceof Error ? e.message : t("No se ha podido entender el texto.", "The text couldn't be understood.")); }
    finally { setBusy(false); }
  }

  const locate = useCallback(async (form: Pick<Form, "address" | "floor" | "door">) => {
    if (form.address.trim().length < 5) return;
    setLocating(true); setFound(null);
    try {
      const r = await fetch("/api/reports/locate", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ query: form.address, floor: form.floor || undefined, door: form.door || undefined }) });
      const j = await r.json();
      if (r.ok) { setFound(j); set({ ref: j.suggestedRef ?? null }); } else setFound({ address: form.address, candidates: [], suggestedRef: null });
    } catch { setFound({ address: form.address, candidates: [], suggestedRef: null }); }
    finally { setLocating(false); }
  }, []);

  // Mientras escribe nombre, teléfono o email, se buscan contactos parecidos para no duplicarlos.
  const query = f.contactId ? "" : f.phone.replace(/\D/g, "").length >= 6 ? f.phone : f.email.includes("@") ? f.email : f.name.trim().length >= 3 ? f.name.trim() : "";
  useEffect(() => {
    if (step !== "confirmar" || !query) return;
    const id = setTimeout(async () => {
      try {
        const r = await fetch(`/api/panel/buscar?q=${encodeURIComponent(query)}`, { cache: "no-store" });
        const j = r.ok ? await r.json() : null;
        setSuggest((j?.contacts?.items ?? []).slice(0, 4));
      } catch { setSuggest([]); }
    }, 300);
    return () => clearTimeout(id);
  }, [query, step]);
  const pickPerson = (c: ContactMatch & { roles?: string[] }) => {
    setPicked(c);
    // Si aún no se sabe su papel, se usa el que ya tiene en los contactos.
    const known = (c.roles ?? []).find((r): r is IntakeRole => r === "propietario" || r === "comprador" || r === "inquilino");
    set({ contactId: c.id, name: c.full_name, phone: c.phone ?? "", email: c.email ?? "", ...(f.role === "otro" && known ? { role: known } : {}) });
  };
  const showSuggest = !f.contactId && query ? suggest : [];

  async function create() {
    setBusy(true); setError(null);
    const body = {
      contact: { id: f.contactId, full_name: f.name, phone: f.phone || null, email: f.email || null, role: f.role },
      asset: f.withAsset ? { ref: f.ref, address: found?.address && f.ref ? found.address : f.address, floor: f.floor || null, door: f.door || null, operation: f.operation, price: num(f.price) } : null,
      lead: f.withLead ? { kind: f.leadKind, budget: f.leadKind === "propietario" ? null : num(f.budget), zone: f.zone || null } : null,
      visit: f.withVisit && f.day ? { day: f.day, time: f.time || null, body: f.visitBody } : null,
      note: f.note || null,
    };
    try {
      const r = await fetch("/api/panel/nuevo/crear", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
      const j = await r.json();
      if (!r.ok) throw new Error(tr(j.error, lang));
      router.push(j.assetId ? `/panel/inmuebles/${j.assetId}?vista=preparar${j.created.asset ? "&generar=1" : ""}` : `/panel/contactos/${j.contactId}`);
    } catch (e) { setError(e instanceof Error ? e.message : t("No se ha podido crear.", "It couldn't be created.")); setBusy(false); }
  }

  const ROLES: [IntakeRole, string][] = [["propietario", t("Propietario", "Owner")], ["comprador", t("Comprador", "Buyer")], ["inquilino", t("Inquilino", "Tenant")]];

  if (step === "escribir") return (
    <section className="card qi" aria-labelledby="qi-h">
      <h2 id="qi-h" className="qi-h">{t("¿Qué te han contado?", "What have you been told?")}</h2>
      <div className="qi-roles" role="group" aria-label={t("Quién es", "Who is it")}>
        {ROLES.map(([k, label]) => <button key={k} type="button" className="toggle" aria-pressed={role === k} onClick={() => setRole(role === k ? null : k)}>{label}</button>)}
      </div>
      <div className="qi-input">
        <textarea className="input txt" rows={6} value={dict.interim ? `${text}${text ? " " : ""}${dict.interim}` : text} onChange={(e) => setText(e.target.value)} readOnly={dict.listening}
          aria-label={t("Lo que te han contado", "What you've been told")}
          placeholder={t("Ej.: Llama Marta Puig, 600 123 456, quiere vender su piso de Carrer de Verdi 34, 3º 1ª, unos 390.000 €. Puede enseñarlo el jueves a las 17:00.", "E.g.: Marta Puig called, 600 123 456, she wants to sell her flat at Carrer de Verdi 34, 3rd 1st, around €390,000. She can show it on Thursday at 5 pm.")} />
        {dict.supported && (
          <button type="button" className={`qi-mic${dict.listening ? " on" : ""}`} onClick={dict.listening ? dict.stop : dict.start} aria-pressed={dict.listening} aria-label={dict.listening ? t("Parar el dictado", "Stop dictation") : t("Dictar", "Dictate")} title={dict.listening ? t("Parar", "Stop") : t("Dictar", "Dictate")}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></svg>
          </button>
        )}
      </div>
      {dict.listening && <p className="qi-live t-13" role="status"><i aria-hidden="true" />{t("Escuchando… habla con normalidad y pulsa el micrófono para terminar.", "Listening… speak normally and tap the microphone to finish.")}</p>}
      {dict.error && <p className="error t-13">{dict.error === "permiso" ? t("Permite el micrófono en el navegador para dictar.", "Allow the microphone in your browser to dictate.") : t("El dictado se ha cortado. Vuelve a pulsar el micrófono.", "Dictation stopped. Tap the microphone again.")}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="qi-actions">
        <button type="button" className="btn acc" disabled={busy || text.trim().length < 8} onClick={understand}>{busy ? t("Entendiendo…", "Understanding…") : t("Continuar", "Continue")}</button>
        <button type="button" className="as-link t-13" onClick={() => { setPicked(null); setSuggest([]); setF({ ...toForm(EMPTY, null), role: role ?? "otro", withAsset: role === "propietario", withLead: !!role, leadKind: role === "inquilino" ? "inquilino" : role === "comprador" ? "comprador" : "propietario" }); setStep("confirmar"); }}>{t("Rellenar a mano", "Fill in manually")}</button>
      </div>
      <p className="muted t-12" style={{ margin: 0 }}>{t("En el siguiente paso revisas todo antes de crear nada.", "In the next step you review everything before anything is created.")}</p>
    </section>
  );

  const en = lang === "en";
  const extras = [f.withAsset && t("inmueble", "property"), f.withLead && t("oportunidad", "opportunity"), f.withVisit && f.day && t("visita", "visit")].filter((x): x is string => !!x);
  const createLabel = f.contactId
    ? extras.length ? `${t("Usar contacto y crear", "Use contact and create")} ${joinList(extras, en)}` : t("Usar contacto", "Use contact")
    : `${t("Crear", "Create")} ${joinList([t("contacto", "contact"), ...extras], en)}`;

  return (
    <div className="qi-confirm">
      <section className="card qi-card">
        <div className="qi-card-h"><span className="eyebrow">{t("Contacto", "Contact")}</span></div>
        {f.contactId && picked ? (
          <div className="qi-match">
            <span>{t("Se usará el contacto que ya tienes:", "This existing contact will be used:")} <b>{picked.full_name}</b>{picked.phone ? ` · ${picked.phone}` : ""}{picked.email ? ` · ${picked.email}` : ""}</span>
            <button type="button" className="as-link t-13" onClick={() => set({ contactId: null })}>{t("Es otra persona", "It's someone else")}</button>
          </div>
        ) : null}
        <div className="form-grid">
          {!f.contactId && <>
            <label className="field">{t("Nombre", "Name")}<input className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} /></label>
            <label className="field">{t("Teléfono", "Phone")}<input className="input" inputMode="tel" value={f.phone} onChange={(e) => set({ phone: e.target.value })} /></label>
            <label className="field">Email<input className="input" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} /></label>
          </>}
          <label className="field">{t("Papel", "Role")}
            <select className="input" value={f.role} onChange={(e) => set({ role: e.target.value as IntakeRole })}>
              <option value="propietario">{t("Propietario", "Owner")}</option><option value="comprador">{t("Comprador", "Buyer")}</option><option value="inquilino">{t("Inquilino", "Tenant")}</option><option value="otro">{t("Otro", "Other")}</option>
            </select>
          </label>
        </div>
        {!f.contactId && showSuggest.length > 0 && (
          <div className="qi-suggest" role="group" aria-label={t("Contactos parecidos", "Similar contacts")}>
            <span className="t-13">{t("¿Es alguno de estos?", "Is it one of these?")}</span>
            {showSuggest.map((c) => (
              <button key={c.id} type="button" className="qi-pick" onClick={() => pickPerson(c)}>
                <b>{c.full_name}</b><span className="muted t-13">{[c.phone, c.email, c.roles.map((r) => tr(r[0].toUpperCase() + r.slice(1), lang)).join(", ")].filter(Boolean).join(" · ")}</span>
              </button>
            ))}
          </div>
        )}
      </section>

      <section className={`card qi-card${f.withAsset ? "" : " off"}`}>
        <label className="qi-card-h crm-check"><input type="checkbox" checked={f.withAsset} onChange={(e) => set({ withAsset: e.target.checked })} /> <span className="eyebrow">{t("Añadir el inmueble a la cartera", "Add the property to the portfolio")}</span></label>
        {f.withAsset && (<>
          <div className="form-grid">
            <label className="field qi-wide">{t("Dirección (calle y número)", "Address (street and number)")}<input className="input" value={f.address} onChange={(e) => set({ address: e.target.value, ref: null })} onBlur={() => { if (!found || found.address !== f.address) void locate(f); }} /></label>
            <label className="field">{t("Planta", "Floor")}<input className="input" value={f.floor} onChange={(e) => set({ floor: e.target.value })} /></label>
            <label className="field">{t("Puerta", "Door")}<input className="input" value={f.door} onChange={(e) => set({ door: e.target.value })} /></label>
            <label className="field">{t("Operación", "Transaction")}<select className="input" value={f.operation} onChange={(e) => set({ operation: e.target.value as Form["operation"] })}><option value="venta">{t("Venta", "Sale")}</option><option value="alquiler">{t("Alquiler", "Rental")}</option></select></label>
            <label className="field">{f.operation === "venta" ? t("Precio (€)", "Price (€)") : t("Renta (€/mes)", "Rent (€/month)")}<input className="input" inputMode="numeric" value={f.price} onChange={(e) => set({ price: e.target.value })} /></label>
          </div>
          <div className="qi-cat">
            {locating ? <p className="muted t-13" style={{ margin: 0 }}>{t("Buscando en el Catastro…", "Searching the Cadastre…")}</p>
              : found && found.candidates.length ? (<>
                <p className="t-13" style={{ margin: 0 }}><b>{t("Catastro", "Cadastre")}:</b> {found.address} · {t(`${found.candidates.length} inmueble${found.candidates.length === 1 ? "" : "s"}`, `${found.candidates.length} unit${found.candidates.length === 1 ? "" : "s"}`)}. {t("Elige la vivienda:", "Choose the home:")}</p>
                <div className="sf-units qi-units" role="radiogroup" aria-label={t("Elige la vivienda", "Choose the home")}>
                  {found.candidates.map((c) => (
                    <label key={c.ref} className={`sf-unit${f.ref === c.ref ? " on" : ""}`}>
                      <input type="radio" name="qi-unit" checked={f.ref === c.ref} onChange={() => set({ ref: c.ref })} />
                      <span><b>{trUnit(c.label, lang)}</b><small>{[trUse(c.use, lang), c.builtM2 ? `${c.builtM2} m²` : null, c.yearBuilt].filter(Boolean).join(" · ")}</small></span>
                      {c.ref === found.suggestedRef && <em>{t("coincide", "match")}</em>}
                    </label>
                  ))}
                </div>
                {f.ref && <p className="muted t-12" style={{ margin: 0 }}>{t("Referencia catastral", "Cadastral reference")}: <code>{fmtRc(f.ref)}</code></p>}
              </>)
              : found ? <p className="muted t-13" style={{ margin: 0 }}>{t("No lo hemos encontrado en el Catastro. Se creará con la dirección y podrás elegir la vivienda al generar el informe.", "We couldn't find it in the Cadastre. It will be created with the address and you can choose the home when the report is generated.")}</p>
              : <button type="button" className="btn ghost sm" onClick={() => locate(f)}>{t("Buscar en el Catastro", "Search the Cadastre")}</button>}
          </div>
        </>)}
      </section>

      <section className={`card qi-card${f.withLead ? "" : " off"}`}>
        <label className="qi-card-h crm-check"><input type="checkbox" checked={f.withLead} onChange={(e) => set({ withLead: e.target.checked })} /> <span className="eyebrow">{t("Crear una oportunidad", "Create an opportunity")}</span></label>
        {f.withLead && (
          <div className="form-grid">
            <label className="field">{t("Tipo", "Type")}<select className="input" value={f.leadKind} onChange={(e) => set({ leadKind: e.target.value as Form["leadKind"] })}><option value="propietario">{t("Captación (propietario)", "Listing (owner)")}</option><option value="comprador">{t("Busca comprar", "Looking to buy")}</option><option value="inquilino">{t("Busca alquilar", "Looking to rent")}</option></select></label>
            {f.leadKind !== "propietario" && <>
              <label className="field">{t("Presupuesto (€)", "Budget (€)")}<input className="input" inputMode="numeric" value={f.budget} onChange={(e) => set({ budget: e.target.value })} /></label>
              <label className="field">{t("Zona", "Area")}<input className="input" value={f.zone} onChange={(e) => set({ zone: e.target.value })} /></label>
            </>}
          </div>
        )}
      </section>

      <section className={`card qi-card${f.withVisit ? "" : " off"}`}>
        <label className="qi-card-h crm-check"><input type="checkbox" checked={f.withVisit} onChange={(e) => set({ withVisit: e.target.checked })} /> <span className="eyebrow">{t("Poner una visita en la agenda", "Add a visit to the agenda")}</span></label>
        {f.withVisit && (
          <div className="form-grid">
            <label className="field">{t("Día", "Day")}<input className="input" type="date" value={f.day} onChange={(e) => set({ day: e.target.value })} /></label>
            <label className="field">{t("Hora", "Time")}<input className="input" type="time" value={f.time} onChange={(e) => set({ time: e.target.value })} /></label>
            <label className="field qi-wide">{t("Descripción", "Description")}<input className="input" value={f.visitBody} onChange={(e) => set({ visitBody: e.target.value })} /></label>
          </div>
        )}
      </section>

      <section className="card qi-card">
        <label className="field">{t("Nota", "Note")}<textarea className="input txt" rows={3} value={f.note} onChange={(e) => set({ note: e.target.value })} /></label>
      </section>

      {error && <p className="error" role="alert">{error}</p>}
      <div className="qi-actions qi-sticky">
        <button type="button" className="btn acc" disabled={busy || f.name.trim().length < 2 || (f.withAsset && f.address.trim().length < 5) || (f.withVisit && !f.day)} onClick={create}>{busy ? t("Creando…", "Creating…") : createLabel}</button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => { setStep("escribir"); setError(null); }}>{t("Volver", "Back")}</button>
      </div>
    </div>
  );
}

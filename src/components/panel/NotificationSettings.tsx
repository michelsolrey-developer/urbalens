"use client";
import { useActionState, useEffect, useState } from "react";
import { useLang, useT } from "@/i18n/client";
import { saveNotifPrefsAction } from "@/app/panel/notify-actions";
import { ALL_KINDS, NOTIF_KINDS } from "@/lib/agency/notify-core";
import type { NotifPrefs } from "@/lib/agency/notify";
import { Msg, Submit } from "./Forms";

type DeviceState = "cargando" | "sin-clave" | "no-compatible" | "ios-instalar" | "bloqueado" | "apagado" | "encendido";

const toKey = (b64: string) => {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Activar o desactivar los avisos push en este navegador o móvil, y enviar uno de prueba. */
export function PushDevice({ publicKey }: { publicKey: string | null }) {
  const t = useT();
  const [state, setState] = useState<DeviceState>("cargando");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
      const standalone = window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
      let next: DeviceState;
      if (!publicKey) { if (alive) setState("sin-clave"); return; }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) next = ios && !standalone ? "ios-instalar" : "no-compatible";
      else if (Notification.permission === "denied") next = "bloqueado";
      else {
        const reg = await navigator.serviceWorker.getRegistration("/");
        next = (await reg?.pushManager.getSubscription()) ? "encendido" : "apagado";
      }
      if (alive) setState(next);
    })().catch(() => { if (alive) setState("no-compatible"); });
    return () => { alive = false; };
  }, [publicKey]);

  async function enable() {
    setBusy(true); setMsg(null);
    try {
      const perm = await Notification.requestPermission();
      if (perm !== "granted") { setState(perm === "denied" ? "bloqueado" : "apagado"); return; }
      const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toKey(publicKey!) });
      const r = await fetch("/api/panel/avisos/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sub.toJSON()) });
      if (!r.ok) throw new Error();
      setState("encendido");
      setMsg({ ok: true, text: t("Activado. Te hemos enviado un aviso de prueba.", "Turned on. We've sent you a test alert.") });
      void fetch("/api/panel/avisos/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ test: true }) });
    } catch {
      setMsg({ text: t("No se han podido activar los avisos en este dispositivo.", "Alerts couldn't be turned on for this device.") });
    } finally { setBusy(false); }
  }

  async function disable() {
    setBusy(true); setMsg(null);
    try {
      const reg = await navigator.serviceWorker.getRegistration("/");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await fetch("/api/panel/avisos/push", { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }) });
        await sub.unsubscribe();
      }
      setState("apagado");
    } finally { setBusy(false); }
  }

  async function test() {
    setBusy(true); setMsg(null);
    const r = await fetch("/api/panel/avisos/push", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ test: true }) }).then((x) => x.json()).catch(() => ({ sent: 0 }));
    setBusy(false);
    setMsg(r.sent ? { ok: true, text: t("Aviso de prueba enviado.", "Test alert sent.") } : { text: t("No ha llegado a ningún dispositivo. Desactívalo y vuelve a activarlo.", "It didn't reach any device. Turn it off and on again.") });
  }

  return (
    <section className="card nf-dev" aria-labelledby="nf-dev-h">
      <div className="eyebrow" id="nf-dev-h">{t("Este dispositivo", "This device")}</div>
      {state === "cargando" ? <p className="muted" style={{ margin: 0 }}>{t("Comprobando…", "Checking…")}</p>
        : state === "sin-clave" ? <p style={{ margin: 0 }}>{t("Los avisos en este dispositivo no están disponibles ahora mismo. Vuelve a intentarlo más tarde.", "Alerts on this device aren't available right now. Please try again later.")}</p>
        : state === "no-compatible" ? <p style={{ margin: 0 }}>{t("Este navegador no admite avisos push. Prueba con Chrome, Edge, Firefox o Safari actualizados.", "This browser doesn't support push alerts. Try an up-to-date Chrome, Edge, Firefox or Safari.")}</p>
        : state === "ios-instalar" ? <p style={{ margin: 0 }}>{t("En iPhone y iPad, primero añade Urbalens a la pantalla de inicio: en Safari pulsa Compartir → «Añadir a pantalla de inicio», abre Urbalens desde ese icono y vuelve aquí.", "On iPhone and iPad, first add Urbalens to your home screen: in Safari tap Share → «Add to Home Screen», open Urbalens from that icon and come back here.")}</p>
        : state === "bloqueado" ? <p style={{ margin: 0 }}>{t("Has bloqueado los avisos de Urbalens en este navegador. Permítelos en los ajustes del sitio (el candado junto a la dirección) y recarga la página.", "You've blocked Urbalens alerts in this browser. Allow them in the site settings (the padlock next to the address) and reload the page.")}</p>
        : (
          <div className="nf-dev-state">
            <span className={`chip ${state === "encendido" ? "ok" : ""}`}><i />{state === "encendido" ? t("Avisos activados", "Alerts on") : t("Avisos desactivados", "Alerts off")}</span>
            {state === "encendido"
              ? <><button type="button" className="btn ghost sm" disabled={busy} onClick={test}>{t("Enviar un aviso de prueba", "Send a test alert")}</button><button type="button" className="as-link t-13" disabled={busy} onClick={disable}>{t("Desactivar", "Turn off")}</button></>
              : <button type="button" className="btn acc" disabled={busy} onClick={enable}>{busy ? t("Activando…", "Turning on…") : t("Activar avisos en este dispositivo", "Turn on alerts for this device")}</button>}
          </div>
        )}
      {msg && <p className={msg.ok ? "ok-msg" : "error"} role={msg.ok ? "status" : "alert"} style={{ margin: 0 }}>{msg.text}</p>}
      <p className="muted t-13" style={{ margin: 0 }}>{t("Actívalo en cada ordenador o móvil donde quieras recibirlos. Solo llegan avisos de tu cartera, nunca publicidad.", "Turn it on for each computer or phone where you want them. Only alerts about your portfolio, never advertising.")}</p>
    </section>
  );
}

/** Qué avisos recibir, de qué inmuebles y cuándo. */
export function NotifPrefsForm({ prefs, emailReady }: { prefs: NotifPrefs; emailReady: boolean }) {
  const t = useT();
  const lang = useLang();
  const en = lang === "en";
  const [s, action] = useActionState(saveNotifPrefsAction, {});
  return (
    <form action={action} className="card stack" style={{ padding: 18 }}>
      <fieldset className="nf-scope">
        <legend className="eyebrow" style={{ marginBottom: 6 }}>{t("De qué inmuebles", "Which properties")}</legend>
        <label><input type="radio" name="scope" value="agencia" defaultChecked={prefs.scope === "agencia"} /> <span><b>{t("Toda la agencia", "The whole agency")}</b><br /><span className="muted t-13">{t("Avisos de todos los inmuebles.", "Alerts for every property.")}</span></span></label>
        <label><input type="radio" name="scope" value="mios" defaultChecked={prefs.scope === "mios"} /> <span><b>{t("Solo los míos", "Only mine")}</b><br /><span className="muted t-13">{t("Los inmuebles que llevas tú y los que no tienen agente, y tu agenda.", "The properties you handle, those without an agent, and your agenda.")}</span></span></label>
      </fieldset>
      <fieldset className="nf-kinds">
        <legend className="eyebrow" style={{ marginBottom: 6 }}>{t("Qué avisos", "Which alerts")}</legend>
        {ALL_KINDS.map((k) => (
          <label key={k}><input type="checkbox" name="kinds" value={k} defaultChecked={prefs.kinds.includes(k)} /><b>{en ? NOTIF_KINDS[k].en : NOTIF_KINDS[k].es}</b><small>{en ? NOTIF_KINDS[k].hint_en : NOTIF_KINDS[k].hint_es}</small></label>
        ))}
      </fieldset>
      <label className="crm-check"><input type="checkbox" name="quiet" value="1" defaultChecked={prefs.quiet} /> <span>{t("No enviar avisos push de 21:00 a 8:00 (se envían a primera hora)", "Don't send push alerts from 9 pm to 8 am (they're sent first thing)")}</span></label>
      <label className="field" style={{ maxWidth: 360 }}>{t("Resumen por correo", "Email summary")}
        <select className="input" name="email" defaultValue={prefs.email}>
          <option value="diario">{t("Cada mañana, si hay avisos sin leer", "Every morning, if there are unread alerts")}</option>
          <option value="semanal">{t("Los lunes", "On Mondays")}</option>
          <option value="nunca">{t("No enviar", "Don't send")}</option>
        </select>
      </label>
      {!emailReady && <p className="muted t-13" style={{ margin: 0 }}>{t("El resumen por correo empezará a enviarse cuando Urbalens tenga su dominio propio; tu elección queda guardada.", "The email summary will start once Urbalens has its own domain; your choice is saved.")}</p>}
      <div><Submit pending={t("Guardando…", "Saving…")}>{t("Guardar ajustes", "Save settings")}</Submit></div>
      <Msg s={s} />
    </form>
  );
}

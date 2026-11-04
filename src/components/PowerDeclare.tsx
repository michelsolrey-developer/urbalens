"use client";
import { useState } from "react";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import type { Registry } from "@/lib/agency/representation-core";
import { tr } from "@/i18n/dict";

/** El propietario marca dónde ha otorgado la autorización. */
export function PowerDeclare({ token, registries, done }: { token: string; registries: { id: Registry; label: string }[]; done: boolean }) {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const [sel, setSel] = useState<Registry[]>([]);
  const [exp, setExp] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(done ? t("Gracias. La inmobiliaria comprobará la autorización.", "Thank you. The agency will check the authorisation.") : null);
  async function send() {
    setBusy(true); setMsg(null);
    const res = await fetch(`/api/poder/${token}/declarar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registries: sel, expires_at: exp || null }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg(j.error ? tr(j.error, lang) : t("No se ha podido guardar.", "Couldn't save.")); return; }
    setMsg(t("Gracias. La inmobiliaria comprobará la autorización y te avisará.", "Thank you. The agency will check the authorisation and let you know."));
    router.refresh();
  }
  return (
    <div className="pw-declare">
      <b>{t("¿Ya lo has hecho? Indícanoslo", "Done it already? Let us know")}</b>
      {registries.map((r) => <label key={r.id} className="crm-check"><input type="checkbox" checked={sel.includes(r.id)} onChange={(e) => setSel((x) => (e.target.checked ? [...x, r.id] : x.filter((y) => y !== r.id)))} /> {r.label}</label>)}
      <label className="field">{t("Fecha de caducidad del apoderamiento, si la indicaste (opcional)", "Expiry date of the power of attorney, if you set one (optional)")}<input className="input" type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></label>
      <div><button type="button" className="btn acc" disabled={busy || !sel.length} onClick={send}>{busy ? t("Guardando…", "Saving…") : t("Ya he dado la autorización", "I have given the authorisation")}</button></div>
      {msg && <p className="ok-msg" role="status" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}

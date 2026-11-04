"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { Registry } from "@/lib/agency/representation-core";

/** El propietario marca dónde ha otorgado la autorización. */
export function PowerDeclare({ token, registries, done }: { token: string; registries: { id: Registry; label: string }[]; done: boolean }) {
  const router = useRouter();
  const [sel, setSel] = useState<Registry[]>([]);
  const [exp, setExp] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(done ? "Gracias. La inmobiliaria comprobará la autorización." : null);
  async function send() {
    setBusy(true); setMsg(null);
    const res = await fetch(`/api/poder/${token}/declarar`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ registries: sel, expires_at: exp || null }) });
    const j = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) { setMsg(j.error ?? "No se ha podido guardar."); return; }
    setMsg("Gracias. La inmobiliaria comprobará la autorización y te avisará.");
    router.refresh();
  }
  return (
    <div className="pw-declare">
      <b>¿Ya lo has hecho? Indícanoslo</b>
      {registries.map((r) => <label key={r.id} className="crm-check"><input type="checkbox" checked={sel.includes(r.id)} onChange={(e) => setSel((x) => (e.target.checked ? [...x, r.id] : x.filter((y) => y !== r.id)))} /> {r.label}</label>)}
      <label className="field">Fecha de caducidad del apoderamiento, si la indicaste (opcional)<input className="input" type="date" value={exp} onChange={(e) => setExp(e.target.value)} /></label>
      <div><button type="button" className="btn acc" disabled={busy || !sel.length} onClick={send}>{busy ? "Guardando…" : "Ya he dado la autorización"}</button></div>
      {msg && <p className="ok-msg" role="status" style={{ margin: 0 }}>{msg}</p>}
    </div>
  );
}

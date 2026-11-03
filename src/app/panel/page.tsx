import type { Metadata } from "next";
import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import type { Alert } from "@/lib/agency/alerts";
import { PanelShell } from "@/components/panel/PanelShell";
import { ProcessQueue } from "@/components/panel/ProcessQueue";
import { refreshAlertsAction } from "./actions";
import { eur } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cartera", robots: { index: false } };

const OP: Record<string, string> = { venta: "Venta", alquiler: "Alquiler", alquiler_temporada: "Temporada" };
const LEVEL: Record<string, [string, string]> = { red: ["no", "Bloqueante"], amber: ["warn", "Atención"], green: ["ok", "Listo"], unknown: ["", "Sin informe"] };
const STATUS: Record<string, string> = { pendiente: "En cola", generando: "Generando…", listo: "Informe listo", error: "Error" };

type Row = { id: string; external_ref: string | null; title: string | null; address: string | null; ref_catastral: string | null; floor: string | null; door: string | null; operation: string | null; price: number | null; report_status: string; alert_level: string; alerts: Alert[]; updated_at: string };

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ q?: string; nivel?: string; op?: string }> }) {
  const m = await requireMembership("/panel");
  const sp = await searchParams;
  const db = createAdminClient();
  let q = db.from("agency_assets").select("id, external_ref, title, address, ref_catastral, floor, door, operation, price, report_status, alert_level, alerts, updated_at").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(500);
  if (sp.nivel && ["red", "amber", "green", "unknown"].includes(sp.nivel)) q = q.eq("alert_level", sp.nivel);
  if (sp.op && OP[sp.op]) q = q.eq("operation", sp.op);
  if (sp.q) q = q.or(`address.ilike.%${sp.q.replace(/[%,()]/g, "")}%,external_ref.ilike.%${sp.q.replace(/[%,()]/g, "")}%,title.ilike.%${sp.q.replace(/[%,()]/g, "")}%`);
  const [{ data: rows }, { data: all }, { count: shares }] = await Promise.all([
    q,
    db.from("agency_assets").select("alert_level, report_status, alerts").eq("agency_id", m.agency.id),
    db.from("agency_shares").select("id", { count: "exact", head: true }).eq("agency_id", m.agency.id).is("revoked_at", null),
  ]);
  const list = (rows ?? []) as Row[];
  const stats = all ?? [];
  const pending = stats.filter((a) => a.report_status === "pendiente" || a.report_status === "generando").length;
  const red = stats.filter((a) => a.alert_level === "red").length;
  const expiring = stats.filter((a) => (a.alerts as Alert[]).some((x) => /^(caduca|caducado)-/.test(x.code))).length;
  const missing = stats.filter((a) => (a.alerts as Alert[]).some((x) => /^falta-/.test(x.code))).length;

  return (
    <PanelShell m={m} current="/panel">
      <ProcessQueue pending={pending} />
      {stats.length === 0 ? (
        <div className="card" style={{ padding: 24 }}>
          <h2 style={{ fontFamily: "var(--f-display)", marginTop: 0 }}>Empieza por tu cartera</h2>
          <p>Importa la exportación de tu CRM o añade un inmueble. Generamos el informe de cada uno y te avisamos de lo que falta o caduca.</p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Link className="btn acc" href="/panel/importar">Importar del CRM</Link><Link className="btn ghost" href="/panel/inmuebles/nuevo">Añadir un inmueble</Link></div>
        </div>
      ) : (
        <>
          <div className="kpis">
            <div className="card kpi"><b className="num">{stats.length}</b><span>Inmuebles en cartera</span></div>
            <div className="card kpi"><b className="num" style={{ color: red ? "var(--no)" : undefined }}>{red}</b><span>Con alertas bloqueantes</span></div>
            <div className="card kpi"><b className="num">{missing}</b><span>Con documentos que faltan</span></div>
            <div className="card kpi"><b className="num">{expiring}</b><span>Con documentos caducados o por caducar</span></div>
            <div className="card kpi"><b className="num">{shares ?? 0}</b><span>Informes compartidos activos</span></div>
          </div>
          <form className="toolbar" action="/panel">
            <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder="Buscar por dirección, referencia o título" aria-label="Buscar" />
            <select className="input" name="nivel" defaultValue={sp.nivel ?? ""} aria-label="Estado" style={{ flex: "0 1 180px" }}><option value="">Todos los estados</option><option value="red">Bloqueante</option><option value="amber">Atención</option><option value="green">Listo</option><option value="unknown">Sin informe</option></select>
            <select className="input" name="op" defaultValue={sp.op ?? ""} aria-label="Operación" style={{ flex: "0 1 160px" }}><option value="">Venta y alquiler</option><option value="venta">Venta</option><option value="alquiler">Alquiler</option><option value="alquiler_temporada">Temporada</option></select>
            <button className="btn ghost" type="submit">Filtrar</button>
          </form>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Inmueble</th><th>Operación</th><th>Precio</th><th>Estado</th><th>Lo más urgente</th></tr></thead>
              <tbody>{list.map((a) => {
                const [cls, label] = LEVEL[a.alert_level] ?? LEVEL.unknown;
                const top = a.alerts[0];
                return (
                  <tr key={a.id}>
                    <td><Link className="addr" href={`/panel/inmuebles/${a.id}`}>{a.title || a.address || a.ref_catastral}</Link>
                      <div className="muted" style={{ fontSize: 12.5 }}>{[a.title ? a.address : null, a.floor && `Planta ${a.floor}`, a.door && `Puerta ${a.door}`, a.external_ref && `Ref. ${a.external_ref}`].filter(Boolean).join(" · ")}</div></td>
                    <td>{OP[a.operation ?? "venta"]}</td>
                    <td className="num">{a.price ? (a.operation === "venta" ? eur(Number(a.price)) : `${eur(Number(a.price))}/mes`) : "—"}</td>
                    <td><span className={`chip ${a.report_status === "listo" ? cls : a.report_status === "error" ? "no" : ""}`}><i />{a.report_status === "listo" ? label : STATUS[a.report_status]}</span></td>
                    <td style={{ fontSize: 13 }}>{top ? <span><span className={`dot ${top.level}`} style={{ marginRight: 6 }} />{top.text}</span> : <span className="muted">—</span>}{a.alerts.length > 1 && <span className="muted"> · +{a.alerts.length - 1}</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {!list.length && <p className="muted">Ningún inmueble coincide con el filtro.</p>}
          <form action={refreshAlertsAction} style={{ marginTop: 12 }}><button className="btn ghost" type="submit">Recalcular alertas</button> <span className="muted" style={{ fontSize: 13 }}>Las caducidades se recalculan cada vez que cambias un expediente.</span></form>
        </>
      )}
    </PanelShell>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { errorSummary, listErrors, sourceHealth, type ErrorFilter } from "@/lib/backoffice/data";
import { purgeResolvedAction, reopenErrorAction, resolveErrorAction } from "../actions";
import { EmptyState } from "@/components/panel/States";
import { IcCheck } from "@/components/panel/Icons";

export const metadata: Metadata = { title: "Errores" };

const FILTERS: [ErrorFilter, string][] = [["abiertos", "Abiertos"], ["resueltos", "Resueltos"], ["todos", "Todos"]];
const fmt = (iso: string) => new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });

function ago(iso: string) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return "ahora";
  if (m < 60) return `hace ${m} min`;
  if (m < 1440) return `hace ${Math.round(m / 60)} h`;
  return `hace ${Math.round(m / 1440)} d`;
}

/** Monitorización de errores: fallos agrupados y salud de las fuentes oficiales. */
export default async function ErrorsPage({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const sp = await searchParams;
  const filter: ErrorFilter = FILTERS.some(([k]) => k === sp.ver) ? (sp.ver as ErrorFilter) : "abiertos";
  const [s, errors, sources] = await Promise.all([errorSummary(), listErrors(filter), sourceHealth()]);
  const down = sources.filter((x) => !x.ok);

  return (
    <>
      <p className="no-print" style={{ margin: "0 0 8px" }}><Link href="/backoffice">← Backoffice</Link></p>
      <div className="pg-head">
        <div><h1>Monitorización de errores</h1><p>Cada fallo se agrupa con los iguales (mismo mensaje y página). Si marcas uno como resuelto y vuelve a pasar, se reabre solo.</p></div>
      </div>

      <div className="kpis">
        <div className="card kpi"><b className={s.open ? "bo-warn-t" : undefined}>{s.open}</b><span>Errores abiertos</span></div>
        <div className="card kpi"><b>{s.active24}</b><span>Abiertos con actividad en 24 h</span></div>
        <div className="card kpi"><b>{s.new24}</b><span>Nuevos en 24 h</span></div>
        <div className="card kpi"><b className={s.sourcesDown ? "bo-no-t" : undefined}>{s.sourcesDown}</b><span>Fuentes oficiales con fallos</span></div>
      </div>

      <div className="bo-bar">
        <div className="auto-tabs" role="tablist" aria-label="Filtrar errores">
          {FILTERS.map(([k, label]) => <Link key={k} href={`/backoffice/errores?ver=${k}`} role="tab" aria-selected={k === filter} className="bo-tab">{label}</Link>)}
        </div>
        {filter !== "abiertos" && errors.some((e) => e.resolved_at) && (
          <form action={purgeResolvedAction}><button className="btn ghost sm" type="submit">Borrar los resueltos</button></form>
        )}
      </div>

      {errors.length ? (
        <ul className="bo-errors">
          {errors.map((e) => (
            <li key={e.id} className={e.resolved_at ? "resolved" : undefined}>
              <details>
                <summary>
                  <span className={`chip ${e.resolved_at ? "ok" : e.source === "servidor" ? "no" : "warn"}`}><i />{e.resolved_at ? "Resuelto" : e.source === "servidor" ? "Servidor" : "Navegador"}</span>
                  <span className="bo-err-main">
                    <b>{e.message}</b>
                    <span className="muted t-13">{[e.path, e.agency, `visto por última vez ${ago(e.last_seen)}`].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="bo-count num" title="Veces que ha ocurrido">{e.count.toLocaleString("es-ES")}×</span>
                </summary>
                <div className="bo-err-body">
                  <dl className="bo-dl">
                    <dt>Primera vez</dt><dd>{fmt(e.first_seen)}</dd>
                    <dt>Última vez</dt><dd>{fmt(e.last_seen)}</dd>
                    {e.digest && <><dt>Código (digest)</dt><dd className="mono">{e.digest}</dd></>}
                    {e.user_agent && <><dt>Navegador</dt><dd className="t-13">{e.user_agent}</dd></>}
                  </dl>
                  {e.stack && <pre className="bo-stack">{e.stack}</pre>}
                  <form action={e.resolved_at ? reopenErrorAction : resolveErrorAction}>
                    <input type="hidden" name="id" value={e.id} />
                    <button className={e.resolved_at ? "btn ghost sm" : "btn acc sm"} type="submit">{e.resolved_at ? "Reabrir" : "Marcar como resuelto"}</button>
                  </form>
                </div>
              </details>
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState icon={<IcCheck size={24} />} title={filter === "abiertos" ? "No hay errores abiertos" : "No hay errores en esta lista"}
          text="Aquí aparecerán los fallos del servidor (páginas, acciones y API) y los del navegador de las agencias, en cuanto ocurran." />
      )}

      <h2 className="pr-h" style={{ marginTop: 28 }}>Fuentes oficiales</h2>
      <p className="muted t-14" style={{ margin: "0 0 12px" }}>{down.length ? `${down.length} de ${sources.length} fuentes fallaron en su última comprobación.` : `Las ${sources.length} fuentes respondieron bien en su última comprobación.`}</p>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Fuente</th><th>Tipo</th><th>Estado</th><th>Filas</th><th>Comprobada</th><th>Detalle</th></tr></thead>
          <tbody>{sources.map((x) => (
            <tr key={x.source}>
              <td className="addr">{x.label}</td>
              <td className="muted">{x.kind}</td>
              <td><span className={`chip ${x.ok ? "ok" : "no"}`}><i />{x.ok ? "Bien" : "Falla"}</span></td>
              <td className="num">{x.rows?.toLocaleString("es-ES") ?? "—"}</td>
              <td className="muted t-13">{ago(x.checked_at)}</td>
              <td className="t-13">{x.detail ?? "—"}</td>
            </tr>
          ))}</tbody>
        </table>
      </div>
    </>
  );
}

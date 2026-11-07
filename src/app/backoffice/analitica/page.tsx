import type { Metadata } from "next";
import Link from "next/link";
import { agencyTable, featureUsage, individualAccounts, usage } from "@/lib/backoffice/data";
import { ColumnChart } from "@/components/panel/Charts";
import { EmptyState } from "@/components/panel/States";
import { IcChart } from "@/components/panel/Icons";

export const metadata: Metadata = { title: "Analítica de uso" };

const PERIODS = [7, 30, 90] as const;
const STATE: Record<string, [string, string]> = { pago: ["ok", "De pago"], prueba: ["", "En prueba"], caducada: ["no", "Prueba caducada"] };
const date = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", year: "2-digit", timeZone: "Europe/Madrid" });

function ago(iso: string | null) {
  if (!iso) return "Nunca";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 60) return m < 1 ? "Ahora" : `Hace ${m} min`;
  if (m < 1440) return `Hace ${Math.round(m / 60)} h`;
  const d = Math.round(m / 1440);
  return d === 1 ? "Ayer" : `Hace ${d} días`;
}

/** Días del periodo, también los que no tuvieron actividad (para que el gráfico no salte). */
function fillDays(days: number, rows: { day: string; users: number; agencies: number }[]) {
  const by = new Map(rows.map((r) => [r.day, r]));
  const out: { key: string; label: string; short: string; users: number; agencies: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000);
    const key = d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
    const r = by.get(key);
    out.push({ key, label: d.toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Madrid" }), short: d.toLocaleDateString("es-ES", { day: "numeric", timeZone: "Europe/Madrid" }), users: r?.users ?? 0, agencies: r?.agencies ?? 0 });
  }
  return out;
}

/** Analítica de uso: quién usa el panel, qué secciones y funciones, y el estado de cada agencia. */
export default async function UsagePage({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const sp = await searchParams;
  const days = PERIODS.find((p) => String(p) === sp.dias) ?? 30;
  const u = await usage(days);
  const [features, agencies, individuals] = await Promise.all([featureUsage(days), agencyTable(u), individualAccounts()]);
  const daily = fillDays(Math.min(days, 90), u.daily);
  const paying = agencies.filter((a) => a.state === "pago").length;
  const trial = agencies.filter((a) => a.state === "prueba").length;
  const expired = agencies.filter((a) => a.state === "caducada").length;
  const hasViews = u.daily.length > 0;

  return (
    <>
      <p className="no-print" style={{ margin: "0 0 8px" }}><Link href="/backoffice">← Backoffice</Link></p>
      <div className="pg-head">
        <div><h1>Analítica de uso</h1><p>Uso del panel de las agencias (sin contar tus propias visitas). Las páginas vistas se apuntan desde hoy; las funciones salen de los datos que ya existían.</p></div>
        <div className="auto-tabs" role="tablist" aria-label="Periodo">
          {PERIODS.map((p) => <Link key={p} href={`/backoffice/analitica?dias=${p}`} role="tab" aria-selected={p === days} className="bo-tab">{p} días</Link>)}
        </div>
      </div>

      <h2 className="pr-h">Agencias</h2>
      <div className="kpis">
        <div className="card kpi"><b>{agencies.length}</b><span>Agencias registradas</span></div>
        <div className="card kpi"><b className="bo-ok-t">{paying}</b><span>De pago</span></div>
        <div className="card kpi"><b>{trial}</b><span>En prueba</span></div>
        <div className="card kpi"><b className={expired ? "bo-no-t" : undefined}>{expired}</b><span>Con la prueba caducada</span></div>
        <div className="card kpi"><b>{individuals}</b><span>Cuentas de particulares</span></div>
      </div>

      <h2 className="pr-h">Actividad en el panel</h2>
      <div className="kpis">
        <div className="card kpi"><b>{u.active.users_1d}</b><span>Personas activas hoy (24 h)</span></div>
        <div className="card kpi"><b>{u.active.users_7d}</b><span>Personas activas en 7 días</span></div>
        <div className="card kpi"><b>{u.active.users_30d}</b><span>Personas activas en 30 días</span></div>
        <div className="card kpi"><b>{u.active.agencies_7d}</b><span>Agencias activas en 7 días</span></div>
        <div className="card kpi"><b>{u.active.agencies_30d}</b><span>Agencias activas en 30 días</span></div>
      </div>

      {hasViews ? (
        <div className="dgrid" style={{ marginBottom: 16 }}>
          <section className="dcard">
            <div className="dc-h"><h2>Personas activas por día</h2><p>Personas distintas que abrieron el panel cada día.</p></div>
            <ColumnChart label={`Personas activas por día en los últimos ${days} días`} height={220}
              series={[{ key: "users", label: "Personas", color: "var(--s1)" }]}
              rows={daily.map((d) => ({ key: d.key, label: d.label, short: d.short, values: { users: d.users } }))} />
          </section>
          <section className="dcard">
            <div className="dc-h"><h2>Secciones más visitadas</h2><p>Páginas vistas, personas y agencias distintas en el periodo.</p></div>
            <table className="tbl bo-compact">
              <thead><tr><th>Sección</th><th className="n">Vistas</th><th className="n">Personas</th><th className="n">Agencias</th></tr></thead>
              <tbody>{u.sections.map((s) => <tr key={s.section}><td className="mono t-13">{s.section}</td><td className="num n">{s.views}</td><td className="num n">{s.users}</td><td className="num n">{s.agencies}</td></tr>)}</tbody>
            </table>
          </section>
        </div>
      ) : (
        <EmptyState icon={<IcChart size={24} />} title="Aún no hay visitas apuntadas" text="Las páginas vistas del panel se registran a partir de este despliegue. En cuanto una agencia entre, verás aquí las personas activas y las secciones que usan." />
      )}

      <h2 className="pr-h" style={{ marginTop: 20 }}>Uso de funciones · últimos {days} días</h2>
      <div className="bo-features">
        {features.map((f) => <div key={f.label} className="card kpi"><b>{f.value.toLocaleString("es-ES")}</b><span>{f.label}</span></div>)}
      </div>

      <h2 className="pr-h" style={{ marginTop: 20 }}>Cada agencia</h2>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Agencia</th><th>Estado</th><th>Alta</th><th className="n">Miembros</th><th className="n">Inmuebles</th><th>Última actividad</th><th className="n">Vistas ({days} d)</th><th className="n">Personas ({days} d)</th></tr></thead>
          <tbody>{agencies.map((a) => {
            const [cls, label] = STATE[a.state];
            return (
              <tr key={a.id}>
                <td className="addr">{a.name}<div className="muted t-12">Plan {a.plan}</div></td>
                <td><span className={`chip ${cls}`}><i />{label}</span>{a.state === "prueba" && a.daysLeft !== null && <div className="muted t-12">{a.daysLeft === 1 ? "Queda 1 día" : `Quedan ${a.daysLeft} días`}</div>}</td>
                <td className="muted t-13">{date(a.created_at)}</td>
                <td className="num n">{a.members}</td>
                <td className="num n">{a.assets}</td>
                <td className="t-13">{ago(a.last)}</td>
                <td className="num n">{a.views}</td>
                <td className="num n">{a.users}</td>
              </tr>
            );
          })}</tbody>
        </table>
      </div>
    </>
  );
}

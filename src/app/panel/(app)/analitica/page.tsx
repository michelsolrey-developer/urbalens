import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { fullAnalytics, parseFilters, type AnaFilters } from "@/lib/agency/analytics";
import { AI_TASKS, CLIENT_GROUPS, MIN_POINTS, shortName } from "@/lib/agency/analytics-core";
import { PanelShell } from "@/components/panel/PanelShell";
import { AutoSelect, BarList, ChartEmpty, ColumnChart, CountUp, SplitBar } from "@/components/panel/Charts";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Analítica", robots: { index: false } };

const CLIENT_COLOR: Record<string, string> = { comprador: "var(--s1)", propietario: "var(--s2)", inquilino: "var(--s3)", otro: "var(--s4)" };
const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)} %`);

function DataTable({ head, rows }: { head: string[]; rows: (string | number)[][] }) {
  return (
    <details className="ana-data"><summary>Ver los datos en tabla</summary>
      <table className="ana-table"><thead><tr>{head.map((h, i) => <th key={h} className={i ? "n" : undefined}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, k) => <td key={k} className={k ? "n" : undefined}>{c}</td>)}</tr>)}</tbody></table>
    </details>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ periodo?: string; op?: string; agente?: string }> }) {
  const m = await requireMembership("/panel/analitica");
  const sp = await searchParams;
  const f = parseFilters(sp);
  const a = await fullAnalytics(m, f);
  const keep = (over: Partial<Record<"periodo" | "op" | "agente", string | null>>) => {
    const base: Record<string, string> = { periodo: String(f.months), op: f.op, ...(f.agent ? { agente: f.agent } : {}) };
    for (const [k, v] of Object.entries(over)) { if (v) base[k] = v; else delete base[k]; }
    if (base.periodo === "6") delete base.periodo;
    if (base.op === "todas") delete base.op;
    return `?${new URLSearchParams(base)}`;
  };
  const period = `${f.months} meses`;
  const r = a.ready, assets = r.listos + r.faltan + r.sinInforme;
  const ops: [AnaFilters["op"], string][] = [["todas", "Todas"], ["venta", "Venta"], ["alquiler", "Alquiler"]];

  return (
    <PanelShell m={m} current="/panel/analitica" title="Analítica" sub="Cómo va tu negocio: oportunidades, cartera, equipo y el trabajo que hacen los agentes de IA.">
      <div className="ana-filters" role="group" aria-label="Filtros">
        <span className="grp" aria-label="Periodo">{([3, 6, 12] as const).map((n) => <Link key={n} href={keep({ periodo: String(n) })} aria-current={f.months === n}>{n} meses</Link>)}</span>
        <span className="grp" aria-label="Operación">{ops.map(([k, n]) => <Link key={k} href={keep({ op: k })} aria-current={f.op === k}>{n}</Link>)}</span>
        {a.members.length > 1 && (
          <AutoSelect name="agente" label="Agente" value={f.agent ?? ""} keep={Object.fromEntries(new URLSearchParams(keep({ agente: null }).slice(1)))}
            options={[["", "Todo el equipo"], ...a.members.map((x) => [x.user_id, x.email] as [string, string])]} />
        )}
      </div>

      <div className="ana-kpis">
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s1)" }}><span>Oportunidades nuevas</span><b><CountUp value={a.kpis.leads} /></b><small>en {period}</small></div>
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s3)", ["--d" as string]: 1 }}><span>Tasa de cierre</span><b>{a.kpis.winRate === null ? "—" : <CountUp value={Math.round(a.kpis.winRate * 100)} suffix=" %" />}</b><small>{a.kpis.won} ganadas de las cerradas</small></div>
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s2)", ["--d" as string]: 2 }}><span>Inmuebles dados de alta</span><b><CountUp value={a.kpis.assets} /></b><small>en {period}</small></div>
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s1)", ["--d" as string]: 3 }}><span>Tiempo ahorrado por la IA</span><b><span className="approx" aria-label="aproximadamente">≈</span><CountUp value={a.ai.hours} decimals={a.ai.hours < 10 ? 1 : 0} suffix=" h" /></b><small>estimación · {a.ai.total} tarea{a.ai.total === 1 ? "" : "s"}</small></div>
      </div>

      <h2 className="ana-sec">Embudo de oportunidades</h2>
      <div className="ana-grid">
        <section className="dcard glow rise">
          <div className="dc-h"><h2>De la primera llamada a la firma</h2><p>Oportunidades creadas en {period} y hasta qué etapa han llegado.</p></div>
          {a.kpis.leads < MIN_POINTS ? <ChartEmpty have={a.kpis.leads} need={MIN_POINTS} what={`oportunidades en ${period}`} action={<Link className="dc-more" href="/panel/leads?nuevo=1">Crear una oportunidad</Link>} />
            : <BarList label="Embudo" rows={a.funnel.map((s) => ({ key: s.key, label: s.label, value: s.value, note: s.rate === null ? undefined : `${pct(s.rate)} de la etapa anterior` }))} />}
        </section>
        <section className="dcard glow rise" style={{ ["--d" as string]: 1 }}>
          <div className="dc-h"><h2>Motivos de pérdida</h2><p>Lo que anotáis al marcar una oportunidad como perdida.</p></div>
          {a.lost.length ? <BarList label="Motivos de pérdida" color="var(--s2)" rows={a.lost.map((x) => ({ key: x.label, label: x.label, value: x.value }))} />
            : <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>No hay oportunidades perdidas en {period}.</p>}
        </section>
        <section className="dcard glow rise wide">
          <div className="dc-h"><h2>Antigüedad del pipeline</h2><p>Oportunidades activas hoy por tiempo en su etapa. Pulsa una columna para verlas.</p></div>
          {a.aging.total < MIN_POINTS ? <ChartEmpty have={a.aging.total} need={MIN_POINTS} what="oportunidades activas" /> : (<>
            <ColumnChart label={`Oportunidades activas por antigüedad: ${a.aging.rows.map((x) => `${x.label} ${x.value}`).join(", ")}`} series={[{ key: "n", label: "Oportunidades", color: "var(--s1)" }]} height={190}
              rows={a.aging.rows.map((x) => ({ key: x.key, label: x.label, short: x.short, values: { n: x.value }, href: `/panel/leads?antiguedad=${x.key}` }))} />
            <p className="ana-note">{a.aging.stale ? `${a.aging.stale} de ${a.aging.total} llevan más de un mes sin cambiar de etapa.` : "Ninguna lleva más de un mes parada."} La antigüedad cuenta desde el último cambio de etapa.</p>
          </>)}
        </section>
      </div>

      <h2 className="ana-sec">Clientes y cartera</h2>
      <div className="ana-grid">
        <section className="dcard glow rise">
          <div className="dc-h"><h2>Nuevos clientes por mes</h2><p>Contactos dados de alta, por su rol principal.</p></div>
          {a.clients.total < MIN_POINTS ? <ChartEmpty have={a.clients.total} need={MIN_POINTS} what="contactos nuevos" action={<Link className="dc-more" href="/panel/importar">Importar contactos</Link>} /> : (<>
            <ColumnChart label={`Nuevos clientes por mes. Total: ${a.clients.total}.`} series={CLIENT_GROUPS.map((g) => ({ ...g, color: CLIENT_COLOR[g.key] }))} rows={a.clients.rows.map((x) => ({ key: x.key, label: x.label, values: x.values }))} />
            <DataTable head={["Mes", ...CLIENT_GROUPS.map((g) => g.label)]} rows={a.clients.rows.map((x) => [x.label, ...CLIENT_GROUPS.map((g) => x.values[g.key])])} />
          </>)}
        </section>
        <section className="dcard glow rise" style={{ ["--d" as string]: 1 }}>
          <div className="dc-h"><h2>Altas en cartera</h2><p>Inmuebles añadidos por mes, por operación.</p></div>
          {a.assetsPerMonth.total < MIN_POINTS ? <ChartEmpty have={a.assetsPerMonth.total} need={MIN_POINTS} what={`inmuebles dados de alta en ${period}`} action={<Link className="dc-more" href="/panel/inmuebles/nuevo">Añadir inmueble</Link>} /> : (<>
            <ColumnChart label={`Altas en cartera por mes. Total: ${a.assetsPerMonth.total}.`} series={[{ key: "venta", label: "Venta", color: "var(--s1)" }, { key: "alquiler", label: "Alquiler", color: "var(--s2)" }]} rows={a.assetsPerMonth.rows.map((x) => ({ key: x.key, label: x.label, values: x.values }))} />
            <DataTable head={["Mes", "Venta", "Alquiler"]} rows={a.assetsPerMonth.rows.map((x) => [x.label, x.values.venta, x.values.alquiler])} />
          </>)}
        </section>
        <section className="dcard glow rise wide">
          <div className="dc-h"><h2>Estado de los expedientes</h2><p>Toda la cartera{f.op !== "todas" ? ` de ${f.op}` : ""}, hoy.</p></div>
          {assets === 0 ? <ChartEmpty have={0} need={1} what="inmueble en cartera" /> : (<>
            <SplitBar label="Expedientes" parts={[
              { key: "listos", label: "Completos", value: r.listos, color: "var(--s1)" },
              { key: "faltan", label: "Falta documentación", value: r.faltan, color: "var(--s2)" },
              { key: "sin", label: "Informe en curso", value: r.sinInforme, color: "var(--s3)" },
            ]} />
            <p className="ana-note">{a.toListing.median === null ? "Aún no hay anuncios aprobados en este periodo." : `Del alta al anuncio aprobado: ${a.toListing.median.toLocaleString("es-ES")} días de mediana (${a.toListing.n} anuncio${a.toListing.n === 1 ? "" : "s"}).`}</p>
          </>)}
        </section>
      </div>

      <h2 className="ana-sec">Trabajo de los agentes de IA</h2>
      <div className="ana-grid">
        <section className="dcard glow rise wide">
          <div className="dc-h"><h2>Lo que la IA ha hecho por la agencia</h2><p>En {period}, para toda la agencia.</p></div>
          {a.ai.total === 0 ? <ChartEmpty have={0} need={1} what="tarea hecha por los agentes" action={<Link className="dc-more" href="/panel/inmuebles/nuevo">Añadir un inmueble</Link>} /> : (<>
            <BarList label="Tareas de la IA" color="var(--s3)" rows={a.ai.rows.map((x) => ({ key: x.key, label: x.label, value: x.value, note: x.value ? `≈ ${Math.round(x.minutes / 6) / 10} h` : undefined }))} />
            <p className="ana-note">Tiempo ahorrado: estimación con lo que tardaría una persona en cada tarea ({AI_TASKS.map((t) => `${t.label.toLowerCase()}, ${t.minutes} min`).join("; ")}). No es una medición.</p>
          </>)}
        </section>
      </div>

      <h2 className="ana-sec">Equipo</h2>
      <section className="dcard glow rise">
        <div className="dc-h"><h2>Actividad por agente</h2><p>Tareas y visitas de la agenda, y notas o llamadas registradas en {period}.</p></div>
        <table className="ana-table">
          <thead><tr><th>Agente</th><th className="n">Hechas</th><th className="n">Visitas</th><th className="n">Vencidas</th><th className="n">Notas y llamadas</th></tr></thead>
          <tbody>{a.team.map((t) => (
            <tr key={t.id}><td title={t.name}>{shortName(t.name)}</td><td className="n">{t.hechas}</td><td className="n">{t.visitas}</td><td className={`n${t.vencidas ? " warn" : ""}`}>{t.vencidas}</td><td className="n">{t.notas}</td></tr>
          ))}</tbody>
        </table>
        <p className="ana-note">«Vencidas»: tareas o visitas con fecha pasada que nadie ha marcado como hechas.</p>
      </section>
    </PanelShell>
  );
}

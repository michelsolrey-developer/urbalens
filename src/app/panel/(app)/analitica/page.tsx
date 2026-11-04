import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { requireMembership } from "@/lib/agency/service";
import { fullAnalytics, parseFilters, type AnaFilters } from "@/lib/agency/analytics";
import { AI_TASKS, CLIENT_GROUPS, MIN_POINTS, shortName } from "@/lib/agency/analytics-core";
import { PanelShell } from "@/components/panel/PanelShell";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { AutoSelect, BarList, ChartEmpty, ColumnChart, CountUp, SplitBar } from "@/components/panel/Charts";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Analytics" : "Analítica", robots: { index: false } };
}

const CLIENT_COLOR: Record<string, string> = { comprador: "var(--s1)", propietario: "var(--s2)", inquilino: "var(--s3)", otro: "var(--s4)" };
const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)} %`);

function DataTable({ head, rows, summary }: { head: string[]; rows: (string | number)[][]; summary: string }) {
  return (
    <details className="ana-data"><summary>{summary}</summary>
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
  const lang = await getLang();
  const t = makeT(lang);
  const L = (x: string) => tr(x, lang);
  const tableSum = t("Ver los datos en tabla", "See the data as a table");
  const keep = (over: Partial<Record<"periodo" | "op" | "agente", string | null>>) => {
    const base: Record<string, string> = { periodo: String(f.months), op: f.op, ...(f.agent ? { agente: f.agent } : {}) };
    for (const [k, v] of Object.entries(over)) { if (v) base[k] = v; else delete base[k]; }
    if (base.periodo === "6") delete base.periodo;
    if (base.op === "todas") delete base.op;
    return `?${new URLSearchParams(base)}`;
  };
  const period = t(`${f.months} meses`, `${f.months} months`);
  const r = a.ready, assets = r.listos + r.faltan + r.sinInforme;
  const ops: [AnaFilters["op"], string][] = [["todas", t("Todas", "All")], ["venta", t("Venta", "Sale")], ["alquiler", t("Alquiler", "Rental")]];

  return (
    <PanelShell m={m} current="/panel/analitica" title={t("Analítica", "Analytics")} sub={t("Cómo va tu negocio: oportunidades, cartera, equipo y el trabajo que hacen los agentes de IA.", "How your business is doing: opportunities, portfolio, team and the work the AI agents do.")}>
      <div className="ana-filters" role="group" aria-label={t("Filtros", "Filters")}>
        <span className="grp" aria-label={t("Periodo", "Period")}>{([3, 6, 12] as const).map((n) => <Link key={n} href={keep({ periodo: String(n) })} aria-current={f.months === n}>{t(`${n} meses`, `${n} months`)}</Link>)}</span>
        <span className="grp" aria-label={t("Operación", "Transaction")}>{ops.map(([k, n]) => <Link key={k} href={keep({ op: k })} aria-current={f.op === k}>{n}</Link>)}</span>
        {a.members.length > 1 && (
          <AutoSelect name="agente" label={t("Agente", "Agent")} value={f.agent ?? ""} keep={Object.fromEntries(new URLSearchParams(keep({ agente: null }).slice(1)))}
            options={[["", t("Todo el equipo", "Whole team")], ...a.members.map((x) => [x.user_id, x.email] as [string, string])]} />
        )}
      </div>

      <div className="ana-kpis">
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s1)" }}><span>{t("Oportunidades nuevas", "New opportunities")}</span><b><CountUp value={a.kpis.leads} /></b><small>{t("en", "in")} {period}</small></div>
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s3)", ["--d" as string]: 1 }}><span>{t("Tasa de cierre", "Win rate")}</span><b>{a.kpis.winRate === null ? "—" : <CountUp value={Math.round(a.kpis.winRate * 100)} suffix=" %" />}</b><small>{t(`${a.kpis.won} ganadas de las cerradas`, `${a.kpis.won} won of those closed`)}</small></div>
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s2)", ["--d" as string]: 2 }}><span>{t("Inmuebles dados de alta", "Properties added")}</span><b><CountUp value={a.kpis.assets} /></b><small>{t("en", "in")} {period}</small></div>
        <div className="ana-kpi rise" style={{ ["--k" as string]: "var(--s1)", ["--d" as string]: 3 }}><span>{t("Tiempo ahorrado por la IA", "Time saved by AI")}</span><b><span className="approx" aria-label={t("aproximadamente", "approximately")}>≈</span><CountUp value={a.ai.hours} decimals={a.ai.hours < 10 ? 1 : 0} suffix=" h" /></b><small>{t("estimación", "estimate")} · {a.ai.total} {t("tarea", "task")}{a.ai.total === 1 ? "" : "s"}</small></div>
      </div>

      <h2 className="ana-sec">{t("Embudo de oportunidades", "Opportunity funnel")}</h2>
      <div className="ana-grid">
        <section className="dcard glow rise">
          <div className="dc-h"><h2>{t("De la primera llamada a la firma", "From first call to signing")}</h2><p>{t(`Oportunidades creadas en ${period} y hasta qué etapa han llegado.`, `Opportunities created in ${period} and how far they got.`)}</p></div>
          {a.kpis.leads < MIN_POINTS ? <ChartEmpty have={a.kpis.leads} need={MIN_POINTS} what={t(`oportunidades en ${period}`, `opportunities in ${period}`)} action={<Link className="dc-more" href="/panel/leads?nuevo=1">{t("Crear una oportunidad", "Create an opportunity")}</Link>} />
            : <BarList label={t("Embudo", "Funnel")} rows={a.funnel.map((s) => ({ key: s.key, label: L(s.label), value: s.value, note: s.rate === null ? undefined : t(`${pct(s.rate)} de la etapa anterior`, `${pct(s.rate)} of the previous stage`) }))} />}
        </section>
        <section className="dcard glow rise" style={{ ["--d" as string]: 1 }}>
          <div className="dc-h"><h2>{t("Motivos de pérdida", "Loss reasons")}</h2><p>{t("Lo que anotáis al marcar una oportunidad como perdida.", "What you note when marking an opportunity as lost.")}</p></div>
          {a.lost.length ? <BarList label={t("Motivos de pérdida", "Loss reasons")} color="var(--s2)" rows={a.lost.map((x) => ({ key: x.label, label: L(x.label), value: x.value }))} />
            : <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t(`No hay oportunidades perdidas en ${period}.`, `No opportunities lost in ${period}.`)}</p>}
        </section>
        <section className="dcard glow rise wide">
          <div className="dc-h"><h2>{t("Antigüedad del pipeline", "Pipeline age")}</h2><p>{t("Oportunidades activas hoy por tiempo en su etapa. Pulsa una columna para verlas.", "Active opportunities today by time in their stage. Click a column to see them.")}</p></div>
          {a.aging.total < MIN_POINTS ? <ChartEmpty have={a.aging.total} need={MIN_POINTS} what={t("oportunidades activas", "active opportunities")} /> : (<>
            <ColumnChart label={`${t("Oportunidades activas por antigüedad", "Active opportunities by age")}: ${a.aging.rows.map((x) => `${L(x.label)} ${x.value}`).join(", ")}`} series={[{ key: "n", label: t("Oportunidades", "Opportunities"), color: "var(--s1)" }]} height={190}
              rows={a.aging.rows.map((x) => ({ key: x.key, label: L(x.label), short: L(x.short), values: { n: x.value }, href: `/panel/leads?antiguedad=${x.key}` }))} />
            <p className="ana-note">{a.aging.stale ? t(`${a.aging.stale} de ${a.aging.total} llevan más de un mes sin cambiar de etapa.`, `${a.aging.stale} of ${a.aging.total} have not changed stage in over a month.`) : t("Ninguna lleva más de un mes parada.", "None has been stuck for over a month.")} {t("La antigüedad cuenta desde el último cambio de etapa.", "Age counts from the last stage change.")}</p>
          </>)}
        </section>
      </div>

      <h2 className="ana-sec">{t("Clientes y cartera", "Clients and portfolio")}</h2>
      <div className="ana-grid">
        <section className="dcard glow rise">
          <div className="dc-h"><h2>{t("Nuevos clientes por mes", "New clients per month")}</h2><p>{t("Contactos dados de alta, por su rol principal.", "Contacts added, by their main role.")}</p></div>
          {a.clients.total < MIN_POINTS ? <ChartEmpty have={a.clients.total} need={MIN_POINTS} what={t("contactos nuevos", "new contacts")} action={<Link className="dc-more" href="/panel/importar">{t("Importar contactos", "Import contacts")}</Link>} /> : (<>
            <ColumnChart label={`${t("Nuevos clientes por mes", "New clients per month")}. Total: ${a.clients.total}.`} series={CLIENT_GROUPS.map((g) => ({ ...g, label: L(g.label), color: CLIENT_COLOR[g.key] }))} rows={a.clients.rows.map((x) => ({ key: x.key, label: L(x.label), values: x.values }))} />
            <DataTable summary={tableSum} head={[t("Mes", "Month"), ...CLIENT_GROUPS.map((g) => L(g.label))]} rows={a.clients.rows.map((x) => [L(x.label), ...CLIENT_GROUPS.map((g) => x.values[g.key])])} />
          </>)}
        </section>
        <section className="dcard glow rise" style={{ ["--d" as string]: 1 }}>
          <div className="dc-h"><h2>{t("Altas en cartera", "New listings")}</h2><p>{t("Inmuebles añadidos por mes, por operación.", "Properties added per month, by transaction.")}</p></div>
          {a.assetsPerMonth.total < MIN_POINTS ? <ChartEmpty have={a.assetsPerMonth.total} need={MIN_POINTS} what={t(`inmuebles dados de alta en ${period}`, `properties added in ${period}`)} action={<Link className="dc-more" href="/panel/inmuebles/nuevo">{t("Añadir inmueble", "Add property")}</Link>} /> : (<>
            <ColumnChart label={`${t("Altas en cartera por mes", "New listings per month")}. Total: ${a.assetsPerMonth.total}.`} series={[{ key: "venta", label: t("Venta", "Sale"), color: "var(--s1)" }, { key: "alquiler", label: t("Alquiler", "Rental"), color: "var(--s2)" }]} rows={a.assetsPerMonth.rows.map((x) => ({ key: x.key, label: L(x.label), values: x.values }))} />
            <DataTable summary={tableSum} head={[t("Mes", "Month"), t("Venta", "Sale"), t("Alquiler", "Rental")]} rows={a.assetsPerMonth.rows.map((x) => [L(x.label), x.values.venta, x.values.alquiler])} />
          </>)}
        </section>
        <section className="dcard glow rise wide">
          <div className="dc-h"><h2>{t("Estado de los expedientes", "Property file status")}</h2><p>{lang === "en" ? `The whole ${f.op === "venta" ? "sale " : f.op === "alquiler" ? "rental " : ""}portfolio, today.` : `Toda la cartera${f.op !== "todas" ? ` de ${f.op}` : ""}, hoy.`}</p></div>
          {assets === 0 ? <ChartEmpty have={0} need={1} what={t("inmueble en cartera", "property in the portfolio")} /> : (<>
            <SplitBar label={t("Expedientes", "Property files")} parts={[
              { key: "listos", label: t("Completos", "Complete"), value: r.listos, color: "var(--s1)" },
              { key: "faltan", label: t("Falta documentación", "Missing documents"), value: r.faltan, color: "var(--s2)" },
              { key: "sin", label: t("Informe en curso", "Report in progress"), value: r.sinInforme, color: "var(--s3)" },
            ]} />
            <p className="ana-note">{a.toListing.median === null ? t("Aún no hay anuncios aprobados en este periodo.", "No listings approved in this period yet.") : t(`Del alta al anuncio aprobado: ${a.toListing.median.toLocaleString("es-ES")} días de mediana (${a.toListing.n} anuncio${a.toListing.n === 1 ? "" : "s"}).`, `From added to listing approved: median of ${a.toListing.median.toLocaleString(locale(lang))} days (${a.toListing.n} listing${a.toListing.n === 1 ? "" : "s"}).`)}</p>
          </>)}
        </section>
      </div>

      <h2 className="ana-sec">{t("Trabajo de los agentes de IA", "AI agents' work")}</h2>
      <div className="ana-grid">
        <section className="dcard glow rise wide">
          <div className="dc-h"><h2>{t("Lo que la IA ha hecho por la agencia", "What AI has done for the agency")}</h2><p>{t(`En ${period}, para toda la agencia.`, `In ${period}, for the whole agency.`)}</p></div>
          {a.ai.total === 0 ? <ChartEmpty have={0} need={1} what={t("tarea hecha por los agentes", "task done by the agents")} action={<Link className="dc-more" href="/panel/inmuebles/nuevo">{t("Añadir un inmueble", "Add a property")}</Link>} /> : (<>
            <BarList label={t("Tareas de la IA", "AI tasks")} color="var(--s3)" rows={a.ai.rows.map((x) => ({ key: x.key, label: L(x.label), value: x.value, note: x.value ? `≈ ${Math.round(x.minutes / 6) / 10} h` : undefined }))} />
            <p className="ana-note">{t("Tiempo ahorrado: estimación con lo que tardaría una persona en cada tarea", "Time saved: an estimate based on how long a person would take for each task")} ({AI_TASKS.map((x) => `${L(x.label).toLowerCase()}, ${x.minutes} min`).join("; ")}). {t("No es una medición.", "It is not a measurement.")}</p>
          </>)}
        </section>
      </div>

      <h2 className="ana-sec">{t("Equipo", "Team")}</h2>
      <section className="dcard glow rise">
        <div className="dc-h"><h2>{t("Actividad por agente", "Activity by agent")}</h2><p>{t(`Tareas y visitas de la agenda, y notas o llamadas registradas en ${period}.`, `Scheduled tasks and viewings, and notes or calls logged in ${period}.`)}</p></div>
        <table className="ana-table">
          <thead><tr><th>{t("Agente", "Agent")}</th><th className="n">{t("Hechas", "Done")}</th><th className="n">{t("Visitas", "Viewings")}</th><th className="n">{t("Vencidas", "Overdue")}</th><th className="n">{t("Notas y llamadas", "Notes and calls")}</th></tr></thead>
          <tbody>{a.team.map((x) => (
            <tr key={x.id}><td title={x.name}>{shortName(x.name)}</td><td className="n">{x.hechas}</td><td className="n">{x.visitas}</td><td className={`n${x.vencidas ? " warn" : ""}`}>{x.vencidas}</td><td className="n">{x.notas}</td></tr>
          ))}</tbody>
        </table>
        <p className="ana-note">{t("«Vencidas»: tareas o visitas con fecha pasada que nadie ha marcado como hechas.", "“Overdue”: tasks or viewings past their date that nobody has marked as done.")}</p>
      </section>
    </PanelShell>
  );
}

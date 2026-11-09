import Link from "@/i18n/Link";
import { IcAlert, IcCalendar, IcCheck, IcChevron, IcClock, IcDoc, IcEye, IcHome } from "./Icons";
import { ChartEmpty, ColumnChart, CountUp, SplitBar } from "./Charts";
import { CLIENT_GROUPS, MIN_POINTS } from "@/lib/agency/analytics-core";
import type { overviewAnalytics } from "@/lib/agency/analytics";
import { localize, makeT, type Lang } from "@/i18n/core";
import type { Approval, Working } from "@/lib/agency/overview-core";
import { approveListingAction } from "@/app/panel/review-actions";
import { tr } from "@/i18n/dict";

export type DashboardData = {
  totals: { assets: number; complete: number; red: number; expiring: number; missing: number; views: number; shares: number; pending: number };
  tasks: { assetId: string; address: string; level: "red" | "amber"; text: string; kind: "falta" | "caduca" | "informe" | "otro" }[];
  month: { year: number; month: number; today?: string; days: Record<number, { count: number; items: { href: string; label: string; kind: "agenda" | "caducidad" }[] }> };
  reviews: { anuncios: number; contratos: number; documentos: number; assets: { id: string; address: string; count: number }[] };
  perMonth: { label: string; value: number }[];
  levels: { red: number; amber: number; green: number; unknown: number };
  recent: { id: string; address: string; status: string; level: string; when: string }[];
  ana: Awaited<ReturnType<typeof overviewAnalytics>>;
  /** Lo que espera a una persona (las primeras) y cuántas hay en total. */
  approvals?: Approval[];
  approvalsTotal?: number;
  /** Lo que los agentes están haciendo ahora. */
  working?: Working[];
};

function ago(iso: string, lang: Lang) {
  const en = lang === "en";
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return en ? "just now" : "ahora";
  if (m < 60) return en ? `${m} min ago` : `hace ${m} min`;
  if (m < 1440) return en ? `${Math.round(m / 60)} h ago` : `hace ${Math.round(m / 60)} h`;
  const d = Math.round(m / 1440);
  return en ? (d === 1 ? "yesterday" : `${d} days ago`) : d === 1 ? "ayer" : `hace ${d} días`;
}

/** Pendiente de tu aprobación, agentes trabajando y pregunta a tu cartera. */
function AgentsOverview({ d, lang }: { d: DashboardData; lang: Lang }) {
  const t = makeT(lang);
  const L = (x: string) => tr(x, lang);
  const approvals = d.approvals ?? [], working = d.working ?? [], total = d.approvalsTotal ?? approvals.length;
  const ASK = [t("¿Qué caduca esta semana?", "What expires this week?"), t("¿Qué inmuebles no se pueden publicar todavía?", "Which properties can't be listed yet?"), t("¿Qué tengo pendiente de revisar?", "What do I have left to review?")];
  const ask = (q: string) => `/panel/asistente?pregunta=${encodeURIComponent(q)}`;
  return (
    <div className="ov-grid">
      <section aria-labelledby="ov-ap">
        <div className="ov-h"><h2 id="ov-ap">{t("Pendiente de tu aprobación", "Awaiting your approval")}</h2>{total > 0 && <span className="muted t-13">{total > approvals.length ? t(`${approvals.length} de ${total}`, `${approvals.length} of ${total}`) : t(`${total} de los agentes`, `${total} from the agents`)}</span>}</div>
        {approvals.length ? (
          <div className="ov-list">
            {approvals.map((a) => (
              <article key={a.key} className="ov-card">
                <div className="ov-row"><span className={`ov-dot ${a.level}`} aria-hidden="true" /><b>{L(a.title)}</b><span className="ov-ref">{a.asset}</span></div>
                <p className="ov-txt">{L(a.text)}</p>
                <div className="ov-actions">
                  <span className="muted t-13">{L(a.agent)} · {ago(a.at, lang)}</span>
                  {a.review !== a.primary.href && <Link className="btn ghost sm" href={a.review}>{a.kind === "rechazo" ? t("Ver por qué", "See why") : t("Revisar", "Review")}</Link>}
                  {a.canApprove
                    ? <form action={approveListingAction}><input type="hidden" name="asset" value={a.assetId} /><button className="btn sm" type="submit">{t("Aprobar", "Approve")}</button></form>
                    : a.primary.href && <Link className="btn sm" href={a.primary.href}>{L(a.primary.label)}</Link>}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="ov-card ov-empty"><IcCheck size={18} /><span>{t("Nada pendiente de aprobar. Cuando un agente prepare un anuncio, un contrato o rechace un documento, aparecerá aquí.", "Nothing awaiting approval. When an agent prepares a listing or a contract, or rejects a document, it will show up here.")}</span></div>
        )}
      </section>
      <section aria-labelledby="ov-wk" className="ov-side">
        <div className="ov-h"><h2 id="ov-wk">{t("Agentes trabajando", "Agents at work")}</h2><span className="muted t-13">{working.length ? t("Ahora", "Now") : ""}</span></div>
        <div className="ov-list">
          {working.length ? working.map((w) => (
            <article key={w.key} className="ov-card" aria-live="polite">
              <div className="ov-row"><span className="ov-av" aria-hidden="true">U</span><span className="ov-shimmer">{L(w.title)}</span><span className="ov-ref">{w.asset}</span></div>
              <p className="ov-txt">{L(w.text)}</p>
              {w.steps.length > 0 && (
                <ul className="ov-steps">{w.steps.map((s, i) => <li key={i} className={s.state}><b aria-hidden="true">{s.state === "ok" ? "✓" : s.state === "error" ? "!" : ""}</b><span>{s.label}</span></li>)}</ul>
              )}
              <div className="ov-prog">
                <span className={`ov-bar${w.total ? "" : " indeterminate"}`}><i style={w.total ? { width: `${Math.round(((w.done ?? 0) / w.total) * 100)}%` } : undefined} /></span>
                {w.total ? <span>{t(`${w.done} de ${w.total} ${w.unit}`, `${w.done} of ${w.total} ${w.unit === "documentos" ? "documents" : w.unit}`)}</span> : null}
              </div>
            </article>
          )) : (
            <div className="ov-card ov-empty"><span className="ov-av" aria-hidden="true">U</span><span>{t("Ningún agente trabajando ahora. Cuando subas documentos o añadas un inmueble, verás aquí su progreso.", "No agent is working right now. When you upload documents or add a property, you'll see their progress here.")}</span></div>
          )}
          <article className="ov-card ov-ask">
            <div className="ov-row"><span className="ov-av" aria-hidden="true">U</span><b>{t("Pregunta a tu cartera", "Ask your portfolio")}</b></div>
            <div className="ov-chips">{ASK.map((q) => <Link key={q} href={ask(q)}>{q}</Link>)}</div>
            <form className="ov-input" action={localize("/panel/asistente", lang)} method="get" role="search">
              <input name="pregunta" placeholder={t("Pregunta lo que quieras…", "Ask anything…")} aria-label={t("Pregunta a tu cartera", "Ask your portfolio")} maxLength={600} autoComplete="off" />
              <button className="btn acc sm" type="submit">{t("Preguntar", "Ask")}</button>
            </form>
            <p className="muted t-12" style={{ margin: 0 }}>{t("Responde con los datos de tu cartera y dice de dónde sale cada uno.", "It answers with your portfolio's data and says where each figure comes from.")}</p>
          </article>
        </div>
      </section>
    </div>
  );
}

const CLIENT_COLOR: Record<string, string> = { comprador: "var(--s1)", propietario: "var(--s2)", inquilino: "var(--s3)", otro: "var(--s4)" };

/** Fila de analítica de la Vista general: pipeline, clientes nuevos y expedientes. */
function Analytics({ a, lang }: { a: DashboardData["ana"]; lang: Lang }) {
  const t = makeT(lang);
  const L = (x: string) => tr(x, lang);
  const r = a.ready, assets = r.listos + r.faltan + r.sinInforme;
  return (
    <section className="dash-ana" aria-labelledby="ana-h">
      <div className="dash-ana-h"><h2 id="ana-h">{t("Tu negocio, ", "Your business, ")}<em>{t("en datos", "in data")}</em></h2><Link className="dc-more" href="/panel/analitica">{t("Ver toda la analítica", "See all analytics")} <IcChevron size={14} /></Link></div>

      <article className="dcard glow rise" style={{ ["--d" as string]: 1 }}>
        <div className="dc-h"><h2>{t("Antigüedad del pipeline", "Pipeline age")}</h2><p>{t("Cuánto llevan las oportunidades activas en su etapa actual.", "How long active opportunities have been in their current stage.")}</p></div>
        {a.aging.total < MIN_POINTS ? <ChartEmpty have={a.aging.total} need={MIN_POINTS} what={t("oportunidades activas", "active opportunities")} action={<Link className="dc-more" href="/panel/leads?nuevo=1">{t("Crear una oportunidad", "Create an opportunity")}</Link>} /> : (<>
          <div className="dc-meta"><span className="dc-big"><CountUp value={a.aging.stale} /><small>{t(`de ${a.aging.total} llevan más de un mes paradas`, `of ${a.aging.total} have been stuck for over a month`)}</small></span></div>
          <ColumnChart label={`${t("Oportunidades activas por antigüedad", "Active opportunities by age")}: ${a.aging.rows.map((x) => `${L(x.label)} ${x.value}`).join(", ")}`} series={[{ key: "n", label: t("Oportunidades", "Opportunities"), color: "var(--s1)" }]} height={200}
            rows={a.aging.rows.map((x) => ({ key: x.key, label: L(x.label), short: L(x.short), values: { n: x.value }, href: `/panel/leads?antiguedad=${x.key}` }))} />
        </>)}
      </article>

      <article className="dcard glow rise" style={{ ["--d" as string]: 2 }}>
        <div className="dc-h"><h2>{t("Nuevos clientes por mes", "New clients per month")}</h2><p>{t("Contactos dados de alta en los últimos 12 meses, por su rol.", "Contacts added in the last 12 months, by role.")}</p></div>
        {a.clients.total < MIN_POINTS ? <ChartEmpty have={a.clients.total} need={MIN_POINTS} what={t("contactos nuevos", "new contacts")} action={<Link className="dc-more" href="/panel/importar">{t("Importar contactos", "Import contacts")}</Link>} /> : (<>
          <div className="dc-meta"><span className="dc-big"><CountUp value={a.clients.total} /><small>{t("en 12 meses", "in 12 months")}</small></span></div>
          <ColumnChart label={`${t("Nuevos clientes por mes", "New clients per month")}. Total: ${a.clients.total}.`} series={CLIENT_GROUPS.map((g) => ({ ...g, label: L(g.label), color: CLIENT_COLOR[g.key] }))} height={200}
            rows={a.clients.rows.map((x) => ({ key: x.key, label: L(x.label), values: x.values }))} />
        </>)}
      </article>

      <article className="dcard glow rise" style={{ ["--d" as string]: 3 }}>
        <div className="dc-h"><h2>{t("Expedientes listos", "Files ready")}</h2><p>{t("Inmuebles con toda la documentación frente a los que tienen algo pendiente.", "Properties with all their documents versus those with something pending.")}</p></div>
        {assets === 0 ? <ChartEmpty have={0} need={1} what={t("inmueble en cartera", "property in the portfolio")} action={<Link className="dc-more" href="/panel/inmuebles/nuevo">{t("Añadir inmueble", "Add property")}</Link>} /> : (<>
          <div className="dc-meta"><span className="dc-big"><CountUp value={Math.round((r.listos / assets) * 100)} suffix="%" /><small>{t("de la cartera, listo para operar", "of the portfolio, ready to transact")}</small></span></div>
          <SplitBar label={t("Expedientes", "Property files")} parts={[
            { key: "listos", label: t("Completos", "Complete"), value: r.listos, color: "var(--s1)" },
            { key: "faltan", label: t("Falta documentación", "Missing documents"), value: r.faltan, color: "var(--s2)" },
            { key: "sin", label: t("Informe en curso", "Report in progress"), value: r.sinInforme, color: "var(--s3)" },
          ]} />
        </>)}
      </article>
    </section>
  );
}

const MONTHS_EN = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const SHORT = ["Ene", "Feb", "Mar", "Abr", "May", "Jun", "Jul", "Ago", "Sep", "Oct", "Nov", "Dic"];
export { SHORT as MONTHS_SHORT };

function Kpi({ tone, icon, label, value, href }: { tone: string; icon: React.ReactNode; label: string; value: React.ReactNode; href: string }) {
  return (
    <Link href={href} className={`dk dk-${tone}`}>
      <span className="dk-ic">{icon}</span>
      <span><span className="dk-l">{label}</span><b>{value}</b></span>
    </Link>
  );
}

function AreaChart({ data, lang }: { data: { label: string; value: number }[]; lang: Lang }) {
  const t = makeT(lang);
  const W = 560, H = 230, pl = 30, pr = 10, pt = 28, pb = 26;
  const max = Math.max(4, ...data.map((d) => d.value));
  const top = Math.ceil(max / 4) * 4;
  const x = (i: number) => pl + (i * (W - pl - pr)) / Math.max(1, data.length - 1);
  const y = (v: number) => pt + (H - pt - pb) * (1 - v / top);
  // Curva suave (Catmull-Rom a Bézier)
  const pts = data.map((d, i) => [x(i), y(d.value)] as const);
  const path = pts.map((p, i) => {
    if (i === 0) return `M${p[0]},${p[1]}`;
    const p0 = pts[i - 2] ?? pts[i - 1], p1 = pts[i - 1], p3 = pts[i + 1] ?? p;
    const c1 = [p1[0] + (p[0] - p0[0]) / 6, p1[1] + (p[1] - p0[1]) / 6], c2 = [p[0] - (p3[0] - p1[0]) / 6, p[1] - (p3[1] - p1[1]) / 6];
    return `C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p[0]},${p[1]}`;
  }).join(" ");
  const peak = data.reduce((m, d, i) => (d.value > data[m].value ? i : m), 0);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="dc-area" role="img" aria-label={t(`Inmuebles añadidos por mes. Máximo: ${data[peak]?.value ?? 0} en ${data[peak]?.label ?? ""}.`, `Properties added per month. Peak: ${data[peak]?.value ?? 0} in ${tr(data[peak]?.label ?? "", lang)}.`)}>
      {[0, 1, 2, 3, 4].map((k) => { const v = (top / 4) * k; return <g key={k}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className="grid" /><text x={pl - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>; })}
      <path d={`${path} L${x(data.length - 1)},${H - pb} L${x(0)},${H - pb} Z`} className="fill" />
      <path d={path} className="line" />
      {data.map((d, i) => <text key={d.label + i} x={x(i)} y={H - 8} textAnchor="middle">{tr(d.label, lang)}</text>)}
      {data[peak]?.value > 0 && <><circle cx={x(peak)} cy={y(data[peak].value)} r="4.5" className="dot" /><text x={x(peak)} y={y(data[peak].value) - 10} textAnchor="middle" className="peak">{data[peak].value}</text></>}
    </svg>
  );
}

function Calendar({ month, lang }: { month: DashboardData["month"]; lang: Lang }) {
  const t = makeT(lang);
  const mName = lang === "en" ? MONTHS_EN[month.month] : MONTHS[month.month];
  const first = new Date(Date.UTC(month.year, month.month, 1));
  const days = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // lunes primero
  const prevDays = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();
  // «Hoy» en hora de Madrid (llega calculado del servidor).
  const isToday = (d: number) => month.today === `${month.year}-${String(month.month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
  const cells: { d: number; cur: boolean }[] = [];
  for (let i = lead; i > 0; i--) cells.push({ d: prevDays - i + 1, cur: false });
  for (let d = 1; d <= days; d++) cells.push({ d, cur: true });
  while (cells.length % 7) cells.push({ d: cells.length - days - lead + 1, cur: false });
  const prev = new Date(Date.UTC(month.year, month.month - 1, 1)), next = new Date(Date.UTC(month.year, month.month + 1, 1));
  const key = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  const list = Object.entries(month.days).flatMap(([d, v]) => v.items.map((it) => ({ d: Number(d), ...it }))).sort((a, b) => a.d - b.d);
  return (
    <>
      <div className="dc-cal-head">
        <h2>{t("Agenda y caducidades", "Schedule and expiries")}</h2>
        <div className="dc-month"><Link href={`/panel?mes=${key(prev)}`} aria-label={t("Mes anterior", "Previous month")}>‹</Link><span>{mName[0].toUpperCase() + mName.slice(1)} {month.year}</span><Link href={`/panel?mes=${key(next)}`} aria-label={t("Mes siguiente", "Next month")}>›</Link></div>
      </div>
      <div className="dc-cal" role="grid" aria-label={t(`Documentos que caducan en ${mName} de ${month.year}`, `Documents expiring in ${mName} ${month.year}`)}>
        {(lang === "en" ? ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] : ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"]).map((d) => <span key={d} className="wd">{d}</span>)}
        {cells.map((c, i) => {
          const hit = c.cur ? month.days[c.d] : undefined;
          return (
            <span key={i} className={`dd${c.cur ? "" : " out"}${hit ? " hit" : ""}${hit?.items.some((x) => x.kind === "agenda") ? " agenda" : ""}${c.cur && isToday(c.d) ? " today" : ""}`} title={hit ? hit.items.map((x) => x.label).join("\n") : undefined}>
              {c.d}{hit && hit.count > 1 && <i>{hit.count}</i>}
            </span>
          );
        })}
      </div>
      {list.length ? (
        <ul className="dc-exp">{list.slice(0, 6).map((x, i) => <li key={i} className={x.kind}><span className="day">{x.d}</span><Link href={x.href}>{x.label}</Link></li>)}{list.length > 6 && <li className="muted">{t(`y ${list.length - 6} más este mes`, `and ${list.length - 6} more this month`)}</li>}</ul>
      ) : <p className="muted dc-empty">{t("Sin visitas, tareas ni caducidades este mes.", "No viewings, tasks or expiries this month.")}</p>}
    </>
  );
}

const TASK_IC = { falta: IcDoc, caduca: IcClock, informe: IcAlert, otro: IcAlert };
const LEVEL_LABEL: Record<string, [string, string]> = { red: ["Bloqueante", "Blocking"], amber: ["Atención", "Attention"], green: ["Listo", "Ready"], unknown: ["Sin informe", "No report"] };
const STATUS_LABEL: Record<string, [string, string]> = { pendiente: ["En cola", "Queued"], generando: ["Generando…", "Generating…"], listo: ["Informe listo", "Report ready"], error: ["Error", "Error"] };

export function Dashboard({ d, name, lang = "es" }: { d: DashboardData; name: string; lang?: Lang }) {
  const tx = makeT(lang);
  const t = d.totals;
  const lv = d.levels, total = Math.max(1, lv.red + lv.amber + lv.green + lv.unknown);
  return (
    <div className="dash">
      <div className="pg-head"><div><h1>{tx("Vista general", "Overview")}</h1><p>{tx("Hola", "Hi")}{name ? `, ${name}` : ""}. {tx("Esto es lo que necesita tu cartera hoy.", "Here is what your portfolio needs today.")}</p></div><div className="pg-actions"><Link className="btn ghost" href="/panel/importar">{tx("Importar del CRM", "Import from CRM")}</Link></div></div>

      <div className="dks">
        <Kpi tone="blue" href="/panel/inmuebles" icon={<IcHome />} label={tx("Expedientes completos", "Complete files")} value={<>{t.complete} <small>{tx("de", "of")} {t.assets}</small></>} />
        <Kpi tone="red" href="/panel/inmuebles?nivel=red" icon={<IcAlert />} label={tx("Con alertas bloqueantes", "With blocking alerts")} value={t.red} />
        <Kpi tone="amber" href="/panel/inmuebles?nivel=amber" icon={<IcClock />} label={tx("Caducan en 90 días", "Expiring within 90 days")} value={t.expiring} />
        <Kpi tone="green" href="/panel/compartidos" icon={<IcEye />} label={tx("Visitas a tus informes", "Views of your reports")} value={<>{t.views} <small>{tx(`en ${t.shares} enlaces`, `across ${t.shares} links`)}</small></>} />
      </div>

      <AgentsOverview d={d} lang={lang} />

      <div className="dgrid">
        <section className="dcard glow rise">
          <div className="dc-h"><h2>{tx("Lo urgente de tu cartera", "Urgent in your portfolio")}</h2><p>{tx("Lo más urgente de tu cartera, primero lo bloqueante.", "The most urgent items in your portfolio, blocking ones first.")}</p></div>
          {d.tasks.length ? (
            <ul className="dc-tasks">{d.tasks.map((x, i) => {
              const Ic = TASK_IC[x.kind];
              return (
                <li key={i}><Link href={`/panel/inmuebles/${x.assetId}`}>
                  <span className={`ti ${x.level}`}><Ic size={17} /></span>
                  <span className="tt"><b>{tr(x.text, lang)}</b><span>{x.address}</span></span>
                  <span className={`chip ${x.level === "red" ? "no" : "warn"}`}><i />{x.level === "red" ? tx("Bloquea", "Blocking") : tx("Revisar", "Review")}</span>
                </Link></li>
              );
            })}</ul>
          ) : (
            <div className="dc-ok"><IcCheck size={28} /><p>{t.assets ? tx("Todo al día. No hay nada urgente.", "All up to date. Nothing urgent.") : tx("Aún no hay inmuebles. Importa tu cartera para empezar.", "No properties yet. Import your portfolio to get started.")}</p></div>
          )}
          {t.pending > 0 && <p className="dc-note">{tx(`${t.pending} informe(s) generándose.`, `${t.pending} report(s) being generated.`)} <Link href="/panel/inmuebles">{tx("Ver cartera", "View portfolio")}</Link></p>}
        </section>

        <section className="dcard glow rise dc-calendar" style={{ ["--d" as string]: 1 }}><Calendar month={d.month} lang={lang} /></section>

        <section className="dcard glow rise" style={{ ["--d" as string]: 2 }}>
          <div className="dc-h"><h2>{tx("Altas en cartera", "New listings")}</h2><p>{tx("Inmuebles añadidos por mes, últimos 12 meses.", "Properties added per month, last 12 months.")}</p></div>
          <AreaChart data={d.perMonth} lang={lang} />
        </section>

        <section className="dcard glow rise" style={{ ["--d" as string]: 3 }}>
          <div className="dc-h"><h2>{tx("Estado de la cartera", "Portfolio status")}</h2><p>{tx("Según las alertas de cada expediente.", "Based on each file's alerts.")}</p></div>
          <div className="dc-stack" role="img" aria-label={tx(`${lv.red} bloqueantes, ${lv.amber} con atención, ${lv.green} listos, ${lv.unknown} sin informe`, `${lv.red} blocking, ${lv.amber} needing attention, ${lv.green} ready, ${lv.unknown} without a report`)}>
            {(["red", "amber", "green", "unknown"] as const).map((k) => lv[k] > 0 && <span key={k} className={k} style={{ width: `${(lv[k] / total) * 100}%` }} />)}
          </div>
          <ul className="dc-legend">{(["red", "amber", "green", "unknown"] as const).map((k) => <li key={k}><span className={`sq ${k}`} />{tx(...LEVEL_LABEL[k])}<b>{lv[k]}</b></li>)}</ul>
          <div className="dc-h" style={{ marginTop: 18 }}><h2 className="t-18">{tx("Últimos movimientos", "Latest activity")}</h2></div>
          <ul className="dc-recent">{d.recent.map((r) => (
            <li key={r.id}><Link href={`/panel/inmuebles/${r.id}`}><span className={`dot ${r.level}`} /><span className="tt"><b>{r.address}</b><span>{STATUS_LABEL[r.status] ? tx(...STATUS_LABEL[r.status]) : r.status} · {r.when}</span></span><IcChevron size={16} /></Link></li>
          ))}{!d.recent.length && <li className="muted">{tx("Sin movimientos todavía.", "No activity yet.")}</li>}</ul>
        </section>
      </div>

      <Analytics a={d.ana} lang={lang} />
    </div>
  );
}

export { IcCalendar };

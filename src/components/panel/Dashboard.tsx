import Link from "@/i18n/Link";
import { IcAlert, IcCalendar, IcCheck, IcChevron, IcClock, IcDoc, IcEye, IcHome } from "./Icons";
import { ChartEmpty, ColumnChart, CountUp, SplitBar } from "./Charts";
import { CLIENT_GROUPS, MIN_POINTS } from "@/lib/agency/analytics-core";
import type { overviewAnalytics } from "@/lib/agency/analytics";

export type DashboardData = {
  totals: { assets: number; complete: number; red: number; expiring: number; missing: number; views: number; shares: number; pending: number };
  tasks: { assetId: string; address: string; level: "red" | "amber"; text: string; kind: "falta" | "caduca" | "informe" | "otro" }[];
  month: { year: number; month: number; days: Record<number, { count: number; items: { href: string; label: string; kind: "agenda" | "caducidad" }[] }> };
  reviews: { anuncios: number; contratos: number; documentos: number; assets: { id: string; address: string; count: number }[] };
  perMonth: { label: string; value: number }[];
  levels: { red: number; amber: number; green: number; unknown: number };
  recent: { id: string; address: string; status: string; level: string; when: string }[];
  ana: Awaited<ReturnType<typeof overviewAnalytics>>;
};

const CLIENT_COLOR: Record<string, string> = { comprador: "var(--s1)", propietario: "var(--s2)", inquilino: "var(--s3)", otro: "var(--s4)" };

/** Fila de analítica de la Vista general: pipeline, clientes nuevos y expedientes. */
function Analytics({ a }: { a: DashboardData["ana"] }) {
  const r = a.ready, assets = r.listos + r.faltan + r.sinInforme;
  return (
    <section className="dash-ana" aria-labelledby="ana-h">
      <div className="dash-ana-h"><h2 id="ana-h">Tu negocio, <em>en datos</em></h2><Link className="dc-more" href="/panel/analitica">Ver toda la analítica <IcChevron size={14} /></Link></div>

      <article className="dcard glow rise" style={{ ["--d" as string]: 1 }}>
        <div className="dc-h"><h2>Antigüedad del pipeline</h2><p>Cuánto llevan las oportunidades activas en su etapa actual.</p></div>
        {a.aging.total < MIN_POINTS ? <ChartEmpty have={a.aging.total} need={MIN_POINTS} what="oportunidades activas" action={<Link className="dc-more" href="/panel/leads?nuevo=1">Crear una oportunidad</Link>} /> : (<>
          <div className="dc-meta"><span className="dc-big"><CountUp value={a.aging.stale} /><small>de {a.aging.total} llevan más de un mes paradas</small></span></div>
          <ColumnChart label={`Oportunidades activas por antigüedad: ${a.aging.rows.map((x) => `${x.label} ${x.value}`).join(", ")}`} series={[{ key: "n", label: "Oportunidades", color: "var(--s1)" }]} height={200}
            rows={a.aging.rows.map((x) => ({ key: x.key, label: x.label, short: x.short, values: { n: x.value }, href: `/panel/leads?antiguedad=${x.key}` }))} />
        </>)}
      </article>

      <article className="dcard glow rise" style={{ ["--d" as string]: 2 }}>
        <div className="dc-h"><h2>Nuevos clientes por mes</h2><p>Contactos dados de alta en los últimos 12 meses, por su rol.</p></div>
        {a.clients.total < MIN_POINTS ? <ChartEmpty have={a.clients.total} need={MIN_POINTS} what="contactos nuevos" action={<Link className="dc-more" href="/panel/importar">Importar contactos</Link>} /> : (<>
          <div className="dc-meta"><span className="dc-big"><CountUp value={a.clients.total} /><small>en 12 meses</small></span></div>
          <ColumnChart label={`Nuevos clientes por mes. Total: ${a.clients.total}.`} series={CLIENT_GROUPS.map((g) => ({ ...g, color: CLIENT_COLOR[g.key] }))} height={200}
            rows={a.clients.rows.map((x) => ({ key: x.key, label: x.label, values: x.values }))} />
        </>)}
      </article>

      <article className="dcard glow rise" style={{ ["--d" as string]: 3 }}>
        <div className="dc-h"><h2>Expedientes listos</h2><p>Inmuebles con toda la documentación frente a los que tienen algo pendiente.</p></div>
        {assets === 0 ? <ChartEmpty have={0} need={1} what="inmueble en cartera" action={<Link className="dc-more" href="/panel/inmuebles/nuevo">Añadir inmueble</Link>} /> : (<>
          <div className="dc-meta"><span className="dc-big"><CountUp value={Math.round((r.listos / assets) * 100)} suffix="%" /><small>de la cartera, listo para operar</small></span></div>
          <SplitBar label="Expedientes" parts={[
            { key: "listos", label: "Completos", value: r.listos, color: "var(--s1)" },
            { key: "faltan", label: "Falta documentación", value: r.faltan, color: "var(--s2)" },
            { key: "sin", label: "Informe en curso", value: r.sinInforme, color: "var(--s3)" },
          ]} />
        </>)}
      </article>
    </section>
  );
}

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

function AreaChart({ data }: { data: { label: string; value: number }[] }) {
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
    <svg viewBox={`0 0 ${W} ${H}`} className="dc-area" role="img" aria-label={`Inmuebles añadidos por mes. Máximo: ${data[peak]?.value ?? 0} en ${data[peak]?.label ?? ""}.`}>
      {[0, 1, 2, 3, 4].map((k) => { const v = (top / 4) * k; return <g key={k}><line x1={pl} x2={W - pr} y1={y(v)} y2={y(v)} className="grid" /><text x={pl - 6} y={y(v) + 4} textAnchor="end">{v}</text></g>; })}
      <path d={`${path} L${x(data.length - 1)},${H - pb} L${x(0)},${H - pb} Z`} className="fill" />
      <path d={path} className="line" />
      {data.map((d, i) => <text key={d.label + i} x={x(i)} y={H - 8} textAnchor="middle">{d.label}</text>)}
      {data[peak]?.value > 0 && <><circle cx={x(peak)} cy={y(data[peak].value)} r="4.5" className="dot" /><text x={x(peak)} y={y(data[peak].value) - 10} textAnchor="middle" className="peak">{data[peak].value}</text></>}
    </svg>
  );
}

function Calendar({ month }: { month: DashboardData["month"] }) {
  const first = new Date(Date.UTC(month.year, month.month, 1));
  const days = new Date(Date.UTC(month.year, month.month + 1, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // lunes primero
  const prevDays = new Date(Date.UTC(month.year, month.month, 0)).getUTCDate();
  const today = new Date();
  const isToday = (d: number) => today.getFullYear() === month.year && today.getMonth() === month.month && today.getDate() === d;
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
        <h2>Agenda y caducidades</h2>
        <div className="dc-month"><Link href={`/panel?mes=${key(prev)}`} aria-label="Mes anterior">‹</Link><span>{MONTHS[month.month][0].toUpperCase() + MONTHS[month.month].slice(1)} {month.year}</span><Link href={`/panel?mes=${key(next)}`} aria-label="Mes siguiente">›</Link></div>
      </div>
      <div className="dc-cal" role="grid" aria-label={`Documentos que caducan en ${MONTHS[month.month]} de ${month.year}`}>
        {["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <span key={d} className="wd">{d}</span>)}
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
        <ul className="dc-exp">{list.slice(0, 6).map((x, i) => <li key={i} className={x.kind}><span className="day">{x.d}</span><Link href={x.href}>{x.label}</Link></li>)}{list.length > 6 && <li className="muted">y {list.length - 6} más este mes</li>}</ul>
      ) : <p className="muted dc-empty">Sin visitas, tareas ni caducidades este mes.</p>}
    </>
  );
}

const TASK_IC = { falta: IcDoc, caduca: IcClock, informe: IcAlert, otro: IcAlert };
const LEVEL_LABEL: Record<string, string> = { red: "Bloqueante", amber: "Atención", green: "Listo", unknown: "Sin informe" };
const STATUS_LABEL: Record<string, string> = { pendiente: "En cola", generando: "Generando…", listo: "Informe listo", error: "Error" };

export function Dashboard({ d, name }: { d: DashboardData; name: string }) {
  const t = d.totals;
  const lv = d.levels, total = Math.max(1, lv.red + lv.amber + lv.green + lv.unknown);
  return (
    <div className="dash">
      <div className="pg-head"><div><h1>Vista general</h1><p>Hola{name ? `, ${name}` : ""}. Esto es lo que necesita tu cartera hoy.</p></div><div className="pg-actions"><Link className="btn ghost" href="/panel/importar">Importar del CRM</Link><Link className="btn acc" href="/panel/inmuebles/nuevo">Añadir inmueble</Link></div></div>

      {(d.reviews.anuncios + d.reviews.contratos + d.reviews.documentos) > 0 && (
        <section className="dash-review" role="status">
          <div>
            <div className="eyebrow">Agentes de IA · pendiente de revisar</div>
            <b>{[d.reviews.anuncios && `${d.reviews.anuncios} anuncio${d.reviews.anuncios === 1 ? "" : "s"}`, d.reviews.contratos && `${d.reviews.contratos} contrato${d.reviews.contratos === 1 ? "" : "s"}`, d.reviews.documentos && `${d.reviews.documentos} documento${d.reviews.documentos === 1 ? "" : "s"} con datos sensibles`].filter(Boolean).join(" · ")}</b>
          </div>
          <ul>{d.reviews.assets.map((a) => <li key={a.id}><Link href={`/panel/inmuebles/${a.id}`}>{a.address}</Link><span className="badge warn">{a.count}</span></li>)}</ul>
        </section>
      )}

      <div className="dks">
        <Kpi tone="blue" href="/panel/inmuebles" icon={<IcHome />} label="Expedientes completos" value={<>{t.complete} <small>de {t.assets}</small></>} />
        <Kpi tone="red" href="/panel/inmuebles?nivel=red" icon={<IcAlert />} label="Con alertas bloqueantes" value={t.red} />
        <Kpi tone="amber" href="/panel/inmuebles?nivel=amber" icon={<IcClock />} label="Caducan en 90 días" value={t.expiring} />
        <Kpi tone="green" href="/panel/compartidos" icon={<IcEye />} label="Visitas a tus informes" value={<>{t.views} <small>en {t.shares} enlaces</small></>} />
      </div>

      <div className="dgrid">
        <section className="dcard glow rise">
          <div className="dc-h"><h2>Pendiente hoy</h2><p>Lo más urgente de tu cartera, primero lo bloqueante.</p></div>
          {d.tasks.length ? (
            <ul className="dc-tasks">{d.tasks.map((x, i) => {
              const Ic = TASK_IC[x.kind];
              return (
                <li key={i}><Link href={`/panel/inmuebles/${x.assetId}`}>
                  <span className={`ti ${x.level}`}><Ic size={17} /></span>
                  <span className="tt"><b>{x.text}</b><span>{x.address}</span></span>
                  <span className={`chip ${x.level === "red" ? "no" : "warn"}`}><i />{x.level === "red" ? "Bloquea" : "Revisar"}</span>
                </Link></li>
              );
            })}</ul>
          ) : (
            <div className="dc-ok"><IcCheck size={28} /><p>{t.assets ? "Todo al día. No hay nada urgente." : "Aún no hay inmuebles. Importa tu cartera para empezar."}</p></div>
          )}
          {t.pending > 0 && <p className="dc-note">{t.pending} informe(s) generándose. <Link href="/panel/inmuebles">Ver cartera</Link></p>}
        </section>

        <section className="dcard glow rise dc-calendar" style={{ ["--d" as string]: 1 }}><Calendar month={d.month} /></section>

        <section className="dcard glow rise" style={{ ["--d" as string]: 2 }}>
          <div className="dc-h"><h2>Altas en cartera</h2><p>Inmuebles añadidos por mes, últimos 12 meses.</p></div>
          <AreaChart data={d.perMonth} />
        </section>

        <section className="dcard glow rise" style={{ ["--d" as string]: 3 }}>
          <div className="dc-h"><h2>Estado de la cartera</h2><p>Según las alertas de cada expediente.</p></div>
          <div className="dc-stack" role="img" aria-label={`${lv.red} bloqueantes, ${lv.amber} con atención, ${lv.green} listos, ${lv.unknown} sin informe`}>
            {(["red", "amber", "green", "unknown"] as const).map((k) => lv[k] > 0 && <span key={k} className={k} style={{ width: `${(lv[k] / total) * 100}%` }} />)}
          </div>
          <ul className="dc-legend">{(["red", "amber", "green", "unknown"] as const).map((k) => <li key={k}><span className={`sq ${k}`} />{LEVEL_LABEL[k]}<b>{lv[k]}</b></li>)}</ul>
          <div className="dc-h" style={{ marginTop: 18 }}><h2 style={{ fontSize: 18 }}>Últimos movimientos</h2></div>
          <ul className="dc-recent">{d.recent.map((r) => (
            <li key={r.id}><Link href={`/panel/inmuebles/${r.id}`}><span className={`dot ${r.level}`} /><span className="tt"><b>{r.address}</b><span>{STATUS_LABEL[r.status] ?? r.status} · {r.when}</span></span><IcChevron size={16} /></Link></li>
          ))}{!d.recent.length && <li className="muted">Sin movimientos todavía.</li>}</ul>
        </section>
      </div>

      <Analytics a={d.ana} />
    </div>
  );
}

export { IcCalendar };

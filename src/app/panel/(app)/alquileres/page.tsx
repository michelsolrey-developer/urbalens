import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { requireMembership } from "@/lib/agency/service";
import { listRentals } from "@/lib/agency/rentals";
import { arrearsByContract, arrearsMetrics, arrearsSettings } from "@/lib/agency/arrears";
import { ArrearsSummary } from "@/components/panel/ArrearsSummary";
import { can } from "@/lib/agency/roles-core";
import { STEP_LABEL } from "@/lib/agency/arrears-core";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Managed rentals" : "Alquileres gestionados", robots: { index: false } };
}

const PAY: Record<string, [string, string, string]> = {
  pagado: ["ok", "Cobrado", "Paid"], parcial: ["warn", "Cobro parcial", "Part paid"], vencido: ["no", "Sin cobrar", "Unpaid"], pendiente: ["", "Aún no vence", "Not due yet"], futuro: ["", "—", "—"],
};

export default async function RentalsPage() {
  const m = await requireMembership("/panel/alquileres");
  const lang = await getLang();
  const t = makeT(lang);
  const loc = locale(lang);
  const [rows, imp, mx, cfg] = await Promise.all([listRentals(m.agency.id), arrearsByContract(m.agency.id), arrearsMetrics(m.agency.id), arrearsSettings(m.agency.id)]);
  const eur = (n: number) => `${n.toLocaleString(loc, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  const d = (x: string) => new Date(`${x}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" });
  const nowT = new Date().getTime();
  const soon = (x: string | null, days: number) => !!x && (new Date(`${x}T12:00:00Z`).getTime() - nowT) / 86_400_000 <= days;
  const paid = rows.filter((r) => r.month?.status === "pagado").length;
  const debt = rows.reduce((s, r) => s + r.owed, 0);
  const owner = rows.reduce((s, r) => s + r.awaitingOwner, 0);
  const ending = rows.filter((r) => soon(r.end, 90)).length;
  const short = (x: string) => new Date(`${x}T12:00:00Z`).toLocaleDateString(loc, { day: "numeric", month: "short" });
  const impStep = (a: NonNullable<ReturnType<typeof imp.get>>) => a.pending_step ? [t("Espera tu aprobación", "Waiting for your approval"), "no"] as const
    : a.status === "plan" ? [t("Plan de pagos en marcha", "Payment plan running"), ""] as const
    : a.status === "pausado" ? [t("Recordatorios en pausa", "Reminders paused"), ""] as const
    : a.promise_date ? [t(`Promesa de pago: ${short(a.promise_date)}`, `Promised: ${short(a.promise_date)}`), ""] as const
    : a.step ? [STEP_LABEL[a.step], ""] as const : [t("Impago abierto", "Unpaid rent open"), ""] as const;
  const waiting = [...imp.values()].filter((a) => a.pending_step).length;
  const impNote = imp.size ? [t(`${imp.size} en impago`, `${imp.size} unpaid`), waiting ? t(`${waiting} espera${waiting === 1 ? "" : "n"} tu aprobación`, `${waiting} awaiting approval`) : null].filter(Boolean).join(" · ") : undefined;
  const stats: [string, string, string?, string?][] = [
    [`${paid}/${rows.length}`, t("Rentas cobradas este mes", "Rents received this month"), undefined, paid < rows.length ? "warn" : undefined],
    [debt ? eur(debt) : "0 €", t("Pendiente de cobro", "Outstanding"), impNote, debt ? "no" : undefined],
    [String(rows.reduce((s, r) => s + r.openIncidents, 0)), t("Incidencias abiertas", "Open issues"), owner ? t(`${owner} esperando al propietario`, `${owner} awaiting the owner`) : undefined],
    [String(ending), t("Contratos que terminan en 90 días", "Contracts ending in 90 days")],
  ];
  return (
    <PanelShell m={m} current="/panel/alquileres" title={t("Alquileres gestionados", "Managed rentals")}
      sub={t("Lo que pasa después de la firma: cobros, actualización de la renta, incidencias e informe mensual al propietario.", "What happens after signing: rent collection, rent updates, issues and the monthly owner report.")}>
      {!rows.length ? (
        <div className="card" style={{ padding: 24 }}>
          <h2 className="h3" style={{ marginTop: 0 }}>{t("Aún no hay alquileres firmados", "No signed rentals yet")}</h2>
          <p className="muted" style={{ marginBottom: 0 }}>{t("Cuando marques como firmado un contrato de alquiler en la ficha del inmueble, aparecerá aquí para gestionarlo.", "When you mark a rental contract as signed in the property file, it will show up here.")} <Link href="/panel/inmuebles">{t("Ir a Inmuebles", "Go to Properties")}</Link></p>
        </div>
      ) : (
        <div className="stack" style={{ gap: 20 }}>
          <ul className="cap-stats">{stats.map(([v, l, s, tone]) => <li key={l}><b style={tone ? { color: `var(--${tone})` } : undefined}>{v}</b><span>{l}</span>{s && <small>{s}</small>}</li>)}</ul>
          <ArrearsSummary stats={mx} days={cfg.days} auto={cfg.auto} canAdmin={can(m.role, "administrar")} />
          <div className="sel-table-wrap">
            <table className="sel-table rt-table">
              <thead><tr><th>{t("Inmueble", "Property")}</th><th>{t("Inquilino", "Tenant")}</th><th>{t("Renta", "Rent")}</th><th>{t("Este mes", "This month")}</th><th>{t("Incidencias", "Issues")}</th><th>{t("Actualización", "Rent update")}</th><th>{t("Fin del periodo", "Term ends")}</th><th>{t("Informe", "Report")}</th></tr></thead>
              <tbody>{rows.map((r) => {
                const pay = r.month ? PAY[r.month.status] : null;
                return (
                  <tr key={r.id}>
                    <th scope="row"><Link href={`/panel/alquileres/${r.id}`}>{r.where}</Link>{r.owner && <div className="muted t-13">{r.owner.full_name}</div>}</th>
                    <td data-label={t("Inquilino", "Tenant")}>{r.tenant?.full_name ?? <span className="muted">—</span>}</td>
                    <td data-label={t("Renta", "Rent")} className="num">{r.rent ? eur(r.rent) : "—"}</td>
                    <td data-label={t("Este mes", "This month")}>{pay ? <span className={`chip ${pay[0]}`}>{lang === "en" ? pay[2] : pay[1]}</span> : "—"}{r.owed > 0 && <div className="t-13" style={{ color: "var(--no)" }}>{t("Debe", "Owes")} {eur(r.owed)}</div>}{imp.get(r.id) && (() => { const [txt, tone] = impStep(imp.get(r.id)!); return <div className={`imp-step${tone ? ` ${tone}` : ""}`}>{txt}</div>; })()}</td>
                    <td data-label={t("Incidencias", "Issues")}>{r.openIncidents ? <>{r.openIncidents}{r.awaitingOwner ? <div className="t-13 muted">{t(`${r.awaitingOwner} con el propietario`, `${r.awaitingOwner} with the owner`)}</div> : null}</> : <span className="muted">0</span>}</td>
                    <td data-label={t("Actualización", "Rent update")}>{r.nextUpdate ? <span className={soon(r.nextUpdate, 45) ? "warn-text" : undefined}>{d(r.nextUpdate)}</span> : "—"}</td>
                    <td data-label={t("Fin del periodo", "Term ends")}>{r.end ? <span className={soon(r.end, 90) ? "warn-text" : undefined}>{d(r.end)}</span> : "—"}</td>
                    <td data-label={t("Informe", "Report")}>{r.report ? <span className={`chip ${r.report.status === "enviado" ? "ok" : r.report.status === "aprobado" ? "" : "warn"}`}>{r.report.status === "enviado" ? t("Enviado", "Sent") : r.report.status === "aprobado" ? t("Aprobado", "Approved") : t("Por revisar", "To review")}</span> : <span className="muted">—</span>}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
        </div>
      )}
    </PanelShell>
  );
}

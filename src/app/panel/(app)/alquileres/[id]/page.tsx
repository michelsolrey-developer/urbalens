import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { requireMembership } from "@/lib/agency/service";
import { rentalDetail } from "@/lib/agency/rentals";
import { INCIDENT_LABEL, INE_IPC_URL, INE_IRAV_URL, monthName } from "@/lib/agency/rentals-core";
import { can } from "@/lib/agency/roles-core";
import { DraftReportForm, IncidentEdit, IncidentForm, PaymentForm, PortalForm, RentUpdateForm, ReportEditor } from "@/components/panel/RentalForms";
import { CopyField } from "@/components/panel/CopyField";
import { ArrearsCard } from "@/components/panel/ArrearsCard";
import { arrearsView } from "@/lib/agency/arrears";
import { madridDay } from "@/lib/time";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Alquiler", robots: { index: false } };

const PAY: Record<string, [string, string]> = { pagado: ["ok", "Cobrado"], parcial: ["warn", "Parcial"], vencido: ["no", "Sin cobrar"], pendiente: ["", "Aún no vence"], futuro: ["", "—"] };
const INC_TONE: Record<string, string> = { abierta: "warn", aprobacion: "warn", aprobada: "ok", rechazada: "no", en_curso: "", resuelta: "ok" };
const INDEX: Record<string, string> = { ipc: "IPC", irav: "IRAV", pactado: "Pactado", otro: "Otro" };

export default async function RentalPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await requireMembership(`/panel/alquileres/${id}`);
  const lang = await getLang();
  const t = makeT(lang);
  const loc = locale(lang);
  const r = await rentalDetail(m, id);
  if (!r) notFound();
  const eur = (n: number) => `${n.toLocaleString(loc, { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
  const d = (x: string) => new Date(x.length === 10 ? `${x}T12:00:00Z` : x).toLocaleDateString(loc, { day: "numeric", month: "short", year: "numeric" });
  const write = can(m.role, "escribir"), approve = can(m.role, "aprobar");
  const now = new Date();
  const periods = [1, 0, 2].map((k) => { const x = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1)).toISOString().slice(0, 10); return { value: x, label: monthName(x) }; });
  const open = r.incidents.filter((x) => x.status !== "resuelta");
  const closed = r.incidents.filter((x) => x.status === "resuelta");
  const k = r.contract;
  const today = madridDay();
  const imp = await arrearsView(m, k, today);
  return (
    <PanelShell m={m} current="/panel/alquileres" title={r.where} sub={[r.tenant ? t(`Inquilino: ${r.tenant.full_name}`, `Tenant: ${r.tenant.full_name}`) : null, r.owner ? t(`Propietario: ${r.owner.full_name}`, `Owner: ${r.owner.full_name}`) : null].filter(Boolean).join(" · ")}>
      <div className="stack" style={{ gap: 16 }}>
        <p style={{ margin: 0 }}><Link href="/panel/alquileres">← {t("Alquileres gestionados", "Managed rentals")}</Link> · <Link href={`/panel/inmuebles/${k.asset_id}`}>{t("Ficha del inmueble", "Property file")}</Link></p>
        <ul className="cap-stats">
          <li><b>{r.rent ? eur(r.rent) : "—"}</b><span>{t("Renta vigente", "Current rent")}</span></li>
          <li><b style={r.owed ? { color: "var(--no)" } : undefined}>{eur(r.owed)}</b><span>{t("Pendiente de cobro", "Outstanding")}</span></li>
          <li><b>{r.nextUpdate ? d(r.nextUpdate) : "—"}</b><span>{t("Próxima actualización", "Next rent update")}</span></li>
          <li><b>{r.end ? d(r.end) : "—"}</b><span>{t("Fin del periodo en curso", "Current term ends")}</span></li>
        </ul>

        <div className="rt-grid">
          <div className="stack" style={{ gap: 16 }}>
            <section className="card" style={{ padding: 20 }}>
              <h2 className="h3" style={{ marginTop: 0 }}>{t("Cobros", "Rent collection")}</h2>
              <ArrearsCard contractId={k.id} tenant={r.tenant?.full_name ?? null} payDay={Number(k.data?.dia_pago) || 5} today={today}
                debt={imp.debt} arrears={imp.arrears} next={imp.next} events={imp.events} hasGuarantor={imp.hasGuarantor}
                plan={imp.plan ? { status: imp.plan.status, total: imp.plan.total, installments: imp.plan.installments, link: imp.plan.link, expires_at: imp.plan.expires_at } : null}
                canWrite={write} canApprove={approve} />
              {r.months.length ? (
                <ul className="rt-months">{r.months.map((x) => (
                  <li key={x.period}>
                    <span><b>{monthName(x.period)}</b><br /><span className={`chip ${PAY[x.status][0]}`}>{PAY[x.status][1]}</span></span>
                    <span>{x.status === "pagado" ? <span className="t-14">{eur(x.paid)}{x.paidAt ? ` · ${d(x.paidAt)}` : ""}</span> : write ? <PaymentForm contractId={k.id} period={x.period} due={Math.max(0, x.due - x.paid) || x.due} /> : <span className="t-14">{eur(x.paid)} / {eur(x.due)}</span>}</span>
                  </li>
                ))}</ul>
              ) : <p className="muted" style={{ margin: 0 }}>{t("El contrato no tiene fecha de inicio: complétala para ver los cobros.", "The contract has no start date: add it to see the payments.")}</p>}
            </section>

            <section className="card" style={{ padding: 20 }}>
              <h2 className="h3" style={{ marginTop: 0 }}>{t("Incidencias", "Issues")}</h2>
              {!open.length && <p className="muted t-14" style={{ marginTop: 0 }}>{t("Nada abierto.", "Nothing open.")}</p>}
              <div className="stack" style={{ gap: 10 }}>
                {open.map((x) => (
                  <div key={x.id} className={`rt-inc${x.urgency === "urgente" ? " urg" : ""}`}>
                    <div className="rt-inline"><b>{x.title}</b><span className={`chip ${INC_TONE[x.status]}`}>{INCIDENT_LABEL[x.status]}</span>{x.urgency === "urgente" && <span className="chip no">{t("Urgente", "Urgent")}</span>}</div>
                    <span className="muted t-13">{[d(x.created_at), x.supplier, x.cost_estimate != null ? t(`presupuesto ${eur(Number(x.cost_estimate))}`, `quote ${eur(Number(x.cost_estimate))}`) : null].filter(Boolean).join(" · ")}</span>
                    {x.description && <p className="t-14" style={{ margin: 0 }}>{x.description}</p>}
                    {x.owner_decision && <p className="t-13" style={{ margin: 0 }}>{x.owner_decision.approved ? t("El propietario lo aprobó", "The owner approved it") : t("El propietario lo rechazó", "The owner rejected it")} {d(x.owner_decision.at)}{x.owner_decision.comment ? `: «${x.owner_decision.comment}»` : "."}</p>}
                    {write && <IncidentEdit contractId={k.id} id={x.id} status={x.status} supplier={x.supplier} estimate={x.cost_estimate == null ? null : Number(x.cost_estimate)} final={x.cost_final == null ? null : Number(x.cost_final)} payer={x.payer} threshold={r.threshold} />}
                  </div>
                ))}
              </div>
              {write && <div style={{ marginTop: 12 }}><IncidentForm contractId={k.id} /></div>}
              {!!closed.length && <details className="cap-lost" style={{ marginTop: 12 }}><summary>{t(`Resueltas (${closed.length})`, `Resolved (${closed.length})`)}</summary><ul>{closed.map((x) => <li key={x.id}>{x.title}{x.cost_final != null ? ` · ${eur(Number(x.cost_final))}` : ""}{x.payer ? ` · ${x.payer}` : ""}{x.resolved_at ? ` · ${d(x.resolved_at)}` : ""}</li>)}</ul></details>}
            </section>

            <section className="card" style={{ padding: 20 }}>
              <h2 className="h3" style={{ marginTop: 0 }}>{t("Informe mensual al propietario", "Monthly owner report")}</h2>
              <p className="muted t-14" style={{ marginTop: 0 }}>{t("Las cifras salen de los cobros e incidencias registrados; la IA solo las redacta. Lo revisa y lo aprueba una persona antes de enviarlo. Del 1 al 3 de cada mes se prepara solo el borrador del mes anterior.", "Figures come from recorded payments and issues; the AI only writes them up. A person reviews and approves it before sending. From the 1st to the 3rd of each month, last month's draft is prepared automatically.")}</p>
              {write && <DraftReportForm contractId={k.id} periods={periods} />}
              <div className="stack" style={{ gap: 14, marginTop: 14 }}>
                {r.reports.slice(0, 3).map((x) => (
                  <div key={x.id} className="stack" style={{ gap: 6 }}>
                    <div className="rt-inline"><b>{monthName(x.period)}</b><span className={`chip ${x.status === "enviado" ? "ok" : x.status === "aprobado" ? "" : "warn"}`}>{x.status === "enviado" ? t(`Enviado ${x.sent_at ? d(x.sent_at) : ""}${x.sent_via === "manual" ? " (a mano)" : ""}`, "Sent") : x.status === "aprobado" ? t("Aprobado", "Approved") : t("Borrador por revisar", "Draft to review")}</span></div>
                    <ReportEditor contractId={k.id} id={x.id} draft={x.draft ?? ""} status={x.status} canApprove={approve} />
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="stack" style={{ gap: 16 }}>
            <section className="card" style={{ padding: 20 }}>
              <h2 className="h3" style={{ marginTop: 0 }}>{t("Plazos del contrato", "Contract terms")}</h2>
              {r.lau ? (
                <ul className="rt-law">
                  <li>{t(`Inicio: ${d(r.lau.start)}. Pactado hasta: ${r.lau.pactEnd ? d(r.lau.pactEnd) : "—"}.`, `Start: ${d(r.lau.start)}. Agreed until: ${r.lau.pactEnd ? d(r.lau.pactEnd) : "—"}.`)}</li>
                  {r.lau.lines.map((l) => <li key={l.source}>{l.text} <a href={l.url} target="_blank" rel="noreferrer">{l.source}</a></li>)}
                </ul>
              ) : <p className="muted t-14" style={{ margin: 0 }}>{t("Sin fecha de inicio en el contrato.", "No start date in the contract.")}</p>}
              <p className="muted t-13" style={{ marginBottom: 0 }}>{t("Información con fuente, no asesoramiento jurídico.", "Sourced information, not legal advice.")}</p>
            </section>

            <section className="card" style={{ padding: 20 }}>
              <h2 className="h3" style={{ marginTop: 0 }}>{t("Actualización de la renta", "Rent update")}</h2>
              {approve ? <RentUpdateForm contractId={k.id} next={r.nextUpdate} ipcUrl={INE_IPC_URL} iravUrl={INE_IRAV_URL} /> : <p className="muted t-14">{t("La aplica quien puede aprobar.", "Applied by someone who can approve.")}</p>}
              {!!r.updates.length && (
                <ul className="doclist" style={{ marginTop: 12 }}>{r.updates.map((u) => <li key={u.effective_date}><div><b>{d(u.effective_date)}</b> · {eur(Number(u.old_rent))} → {eur(Number(u.new_rent))} · {Number(u.pct).toLocaleString(loc)} % {INDEX[u.index_name] ?? u.index_name}{u.index_ref ? <span className="muted"> · {u.index_ref}</span> : null}</div></li>)}</ul>
              )}
            </section>

            <section className="card" style={{ padding: 20 }}>
              <h2 className="h3" style={{ marginTop: 0 }}>{t("Portal del propietario", "Owner portal")}</h2>
              <p className="muted t-14" style={{ marginTop: 0 }}>{t("Un enlace con tu marca donde ve los cobros, las incidencias, aprueba presupuestos y lee los informes. Sin contraseñas.", "A branded link to see payments and issues, approve quotes and read reports. No passwords.")}</p>
              {r.portal ? (<>
                <CopyField value={r.portal.link} />
                <p className="muted t-13" style={{ marginBottom: 0 }}>{r.portal.views ? t(`Abierto ${r.portal.views} ${r.portal.views === 1 ? "vez" : "veces"}${r.portal.viewedAt ? `, la última el ${d(r.portal.viewedAt)}` : ""}.`, `Opened ${r.portal.views}×.`) : t("Aún no lo ha abierto.", "Not opened yet.")}</p>
              </>) : write ? <PortalForm contractId={k.id} assetId={k.asset_id} label={t("Crear su portal", "Create the portal")} /> : null}
            </section>
          </div>
        </div>
      </div>
    </PanelShell>
  );
}

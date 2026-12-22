import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { DraftReportButton, EditClientButton, ReviewReportButton, SendPortalButton } from "@/components/panel/Clients";
import { requireMembership } from "@/lib/agency/service";
import { clientView, contactOptions, prevMonth } from "@/lib/agency/clients";
import { can } from "@/lib/agency/roles-core";
import { monthName } from "@/lib/agency/rentals-core";
import { eur } from "@/lib/format";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Cliente", robots: { index: false } };
/** Días desde una fecha (fuera del componente: depende de la hora actual). */
function daysSince(x: string) { return Math.floor((Date.now() - new Date(x).getTime()) / 86_400_000); }
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const m = await requireMembership(`/panel/clientes/${id}`);
  const lang = await getLang();
  const t = makeT(lang);
  const loc = locale(lang);
  const v = await clientView(m.agency.id, id).catch(() => null);
  if (!v) notFound();
  const { client: c, contact, stats, groups, reports, portal } = v;
  const write = can(m.role, "escribir"), approve = can(m.role, "aprobar");
  const contacts = write ? await contactOptions(m.agency.id) : [];
  const month = new Date().toLocaleDateString(loc, { month: "long", timeZone: "Europe/Madrid" });
  const day = (x: string) => new Date(x).toLocaleDateString(loc, { day: "numeric", month: "short", timeZone: "Europe/Madrid" }).replace(".", "");
  const ago = (x: string) => { const d = daysSince(x); return d <= 0 ? t("hoy", "today") : d === 1 ? t("ayer", "yesterday") : t(`hace ${d} días`, `${d} days ago`); };
  const free = stats.units - stats.rented;
  const email = c.email ?? contact?.email ?? null, phone = c.phone ?? contact?.phone ?? null;
  const prev = prevMonth();
  const hasPrev = reports.some((r) => r.period === prev);
  const last = reports.find((r) => r.status === "enviado");
  const Mon = (p: string) => { const s = monthName(p); return s.charAt(0).toUpperCase() + s.slice(1); };
  const money = (n: number | null, perMonth: boolean) => (n == null ? "—" : perMonth ? `${eur(n, lang)}${t("/mes", "/mo")}` : eur(n, lang));
  const sub = [c.kind === "sociedad" ? t("Sociedad", "Company") : t("Persona", "Person"), c.tax_id && `${c.kind === "sociedad" ? "CIF" : "NIF"} ${c.tax_id}`, contact && c.kind === "sociedad" && t(`contacto ${contact.full_name}`, `contact ${contact.full_name}`)].filter(Boolean).join(" · ");
  return (
    <PanelShell m={m} current="/panel/clientes" title={c.name} sub={sub}
      actions={write ? <>{stats.units > 0 && <SendPortalButton clientId={c.id} />}<EditClientButton c={c} contacts={contacts} /></> : undefined}>
      <p className="ed-back"><Link href="/panel/clientes">{t("← Clientes", "← Clients")}</Link></p>
      <ul className="cap-stats ed-stats">
        <li><b>{t(`${stats.rented} de ${stats.units}`, `${stats.rented} of ${stats.units}`)}</b><span>{t("Unidades alquiladas", "Units let")}</span><small>{!stats.units ? t("Sin inmuebles", "No properties") : free ? t(`${free} ${free === 1 ? "libre" : "libres"}`, `${free} vacant`) : t("Todas alquiladas", "All let")}</small></li>
        <li><b>{stats.rent ? eur(stats.rent, lang) : "—"}</b><span>{t(`Renta de ${month}`, `Rent for ${month}`)}</span>{stats.unpaid > 0 ? <small className="ed-bad">{t(`${eur(stats.unpaid, lang)} sin cobrar`, `${eur(stats.unpaid, lang)} unpaid`)}</small> : stats.rent ? <small>{t("Todo cobrado", "All collected")}</small> : null}</li>
        <li><b>{stats.incidents}</b><span>{t("Incidencias abiertas", "Open issues")}</span>{stats.awaiting > 0 && <small>{t(`${stats.awaiting} ${stats.awaiting === 1 ? "espera" : "esperan"} su visto bueno`, `${stats.awaiting} awaiting approval`)}</small>}</li>
        <li><b>{stats.fee ? eur(stats.fee, lang) : "—"}</b><span>{t(`Honorarios de ${month}`, `Fees for ${month}`)}</span><small>{tr(v.feeText, lang)}</small></li>
      </ul>
      <div className="ed-facts">
        <div><span>{t("Persona de contacto", "Contact person")}</span><b>{contact?.full_name ?? (c.kind === "persona" ? c.name : <span className="muted">{t("Sin anotar", "Not recorded")}</span>)}</b>
          {(phone || email) && <small>{phone && <a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>}{phone && email && " · "}{email && <a href={`mailto:${email}`}>{email}</a>}</small>}</div>
        <div><span>{t("Honorarios de gestión", "Management fee")}</span><b>{tr(v.feeText, lang)}</b>{c.fee_type !== "ninguno" && <small className="muted">{t("IVA aparte", "VAT not included")}</small>}</div>
        <div><span>{t("Portal del propietario", "Owner portal")}</span><b>{!portal ? <span className="muted">{t("Aún no enviado", "Not sent yet")}</span> : portal.viewedAt ? t(`Visto ${ago(portal.viewedAt)}`, `Seen ${ago(portal.viewedAt)}`) : t("Enviado, sin abrir", "Sent, not opened")}</b><small className="muted">{t("Un enlace para toda su cartera", "One link for their whole portfolio")}</small></div>
        <div><span>{t("Informe mensual", "Monthly report")}</span><b>{last ? t(`${Mon(last.period).split(" de ")[0]} · enviado`, `${Mon(last.period).split(" de ")[0]} · sent`) : <span className="muted">{t("Ninguno enviado", "None sent")}</span>}</b>
          <small className="muted">{last?.sent_at ? t(`El ${day(last.sent_at)}${last.sent_via === "correo" ? ", por correo" : ", a mano"}`, `On ${day(last.sent_at)}${last.sent_via === "correo" ? ", by email" : ", manually"}`) : t("Se prepara del 1 al 3 de cada mes", "Prepared on the 1st–3rd of each month")}</small></div>
      </div>
      {c.notes && <p className="ed-notes t-14">{c.notes}</p>}

      <div className="ed-sec"><h2>{t("Edificios e inmuebles", "Buildings and properties")}</h2><span className="muted t-13">{t(`${stats.units} ${stats.units === 1 ? "unidad" : "unidades"}`, `${stats.units} unit${stats.units === 1 ? "" : "s"}`)}</span></div>
      {groups.length ? <div className="tbl-wrap"><table className="tbl stack tbl-units tbl-client-units">
        <thead><tr><th>{t("Unidad", "Unit")}</th><th>{t("Tipo", "Type")}</th><th>{t("Estado", "Status")}</th><th>{t("Inquilino", "Tenant")}</th><th>{t("Renta / precio", "Rent / price")}</th></tr></thead>
        {groups.map((g) => (
          <tbody key={g.building?.id ?? "sueltos"}>
            <tr className="cl-grp"><td colSpan={5}>{g.building ? <Link href={`/panel/edificios/${g.building.id}`}>{g.building.name}</Link> : <b>{t("Inmuebles sueltos", "Standalone properties")}</b>} <span>· {t(`${g.units.filter((u) => !u.room).length} ${g.units.filter((u) => !u.room).length === 1 ? "unidad" : "unidades"}`, `${g.units.filter((u) => !u.room).length} unit(s)`)}</span></td></tr>
            {g.units.map((u) => (
              <tr key={u.id} className={u.room ? "ed-room" : undefined}>
                <td><Link className="addr" href={u.contractId ? `/panel/alquileres/${u.contractId}` : `/panel/inmuebles/${u.id}`}>{u.label}</Link></td>
                <td className="t-14" data-label={t("Tipo", "Type")}>{tr(u.type, lang)}</td>
                <td data-label={t("Estado", "Status")}><span className={`chip ${u.status.tone}`}><i />{tr(u.status.text, lang)}</span></td>
                <td className="t-14" data-label={t("Inquilino", "Tenant")}>{u.tenant ?? <span className="muted">—</span>}</td>
                <td className="num" data-label={t("Renta / precio", "Rent / price")}>{money(u.amount, u.perMonth)}</td>
              </tr>
            ))}
          </tbody>
        ))}
      </table></div> : <div className="card ed-empty"><p className="muted" style={{ margin: 0 }}>{t("Este cliente aún no tiene inmuebles. Asígnaselos desde la ficha de cada inmueble o edificio, en «Propietario».", "This client has no properties yet. Assign them from each property or building page, under “Owner”.")}</p></div>}

      <div className="ed-sec" style={{ marginTop: 22 }}><h2>{t("Informes mensuales", "Monthly reports")}</h2><span className="muted t-13">{t("Uno por cliente, con todos sus inmuebles", "One per client, with all their properties")}</span></div>
      <ul className="cl-reps">
        {write && !hasPrev && stats.rented > 0 && (
          <li><span><b>{Mon(prev)}</b> · <span className="muted t-14">{t("aún sin preparar", "not prepared yet")}</span></span><DraftReportButton clientId={c.id} period={prev} label={t("Preparar borrador", "Prepare draft")} primary /></li>
        )}
        {reports.map((r) => (
          <li key={r.id}>
            <span><b>{Mon(r.period)}</b> · <span className="muted t-14">{r.status === "enviado"
              ? t(`enviado el ${r.sent_at ? day(r.sent_at) : "—"}${r.sent_via === "manual" ? " (a mano)" : ""}`, `sent on ${r.sent_at ? day(r.sent_at) : "—"}${r.sent_via === "manual" ? " (manually)" : ""}`)
              : t(`borrador: ${eur(r.data.paid ?? 0, lang)} cobrados de ${eur(r.data.due ?? 0, lang)}${r.data.opened?.length ? `, ${r.data.opened.length} ${r.data.opened.length === 1 ? "incidencia" : "incidencias"}` : ""}`, `draft: ${eur(r.data.paid ?? 0, lang)} collected of ${eur(r.data.due ?? 0, lang)}`)}</span></span>
            {r.status === "enviado" ? <span className="chip ok"><i />{t("Enviado", "Sent")}</span>
              : approve ? <span className="cl-rep-act">{write && <DraftReportButton clientId={c.id} period={r.period} label={t("Recalcular", "Recalculate")} />}<ReviewReportButton id={r.id} clientId={c.id} month={monthName(r.period)} draft={r.draft ?? ""} email={email} /></span>
              : <span className="chip warn"><i />{t("Por revisar", "To review")}</span>}
          </li>
        ))}
        {!reports.length && (hasPrev || !stats.rented || !write) && <li><span className="muted t-14">{stats.rented ? t("Aún no hay informes. Se preparan solos del 1 al 3 de cada mes.", "No reports yet. They're prepared on the 1st–3rd of each month.") : t("Cuando tenga un alquiler firmado, aquí verás su informe de cada mes.", "Once there's a signed lease, its monthly report appears here.")}</span></li>}
      </ul>
    </PanelShell>
  );
}

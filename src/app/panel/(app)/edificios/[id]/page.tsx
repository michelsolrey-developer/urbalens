import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { AddUnitsButton, EditBuildingButton } from "@/components/panel/Buildings";
import { requireMembership } from "@/lib/agency/service";
import { buildingView } from "@/lib/agency/buildings";
import { clientOptions, contactOptions } from "@/lib/agency/clients";
import { AssignClient } from "@/components/panel/Clients";
import { can } from "@/lib/agency/roles-core";
import { eur } from "@/lib/format";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Edificio", robots: { index: false } };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const RESULT: Record<string, [string, string]> = { favorable: ["favorable", "passed"], condicionada: ["condicionada", "conditional"], desfavorable: ["desfavorable", "failed"] };

export default async function BuildingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const m = await requireMembership(`/panel/edificios/${id}`);
  const lang = await getLang();
  const t = makeT(lang);
  const loc = locale(lang);
  const v = await buildingView(m.agency.id, id).catch(() => null);
  if (!v) notFound();
  const { building: b, units, stats, ite } = v;
  const write = can(m.role, "escribir");
  const [opts, contacts] = await Promise.all([clientOptions(m.agency.id), write ? contactOptions(m.agency.id) : Promise.resolve([])]);
  const owner = opts.find((c) => c.id === b.client_id) ?? null;
  const month = new Date().toLocaleDateString(loc, { month: "long", timeZone: "Europe/Madrid" });
  const monthYear = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString(loc, { month: "short", year: "numeric" }).replace(".", "");
  const place = b.address?.startsWith(`${b.name}, `) ? b.address.slice(b.name.length + 2) : null;
  const free = stats.units - stats.rented;
  const money = (n: number | null, perMonth: boolean) => (n == null ? "—" : perMonth ? `${eur(n, lang)}${t("/mes", "/mo")}` : eur(n, lang));
  return (
    <PanelShell m={m} current="/panel/inmuebles" title={b.name} sub={[place, b.parcel_ref && `${t("finca", "parcel")} ${b.parcel_ref}`].filter(Boolean).join(" · ") || undefined}
      actions={write ? <><AddUnitsButton buildingId={b.id} hasParcel={!!b.parcel_ref} /><EditBuildingButton b={b} /></> : undefined}>
      <p className="ed-back"><Link href="/panel/inmuebles?ver=edificios">{t("← Edificios", "← Buildings")}</Link></p>
      {(ite.tone === "no" || ite.tone === "warn") && (
        <div className={`ed-ite ${ite.tone}`} role="status">
          <span><b>ITE: {tr(ite.text, lang).toLowerCase()}.</b> {ite.tone === "no" ? t("Pide la inspección al administrador de fincas y anota la fecha y el resultado.", "Ask the property manager for the inspection and record its date and result.") : t("Avisa al administrador de fincas para programarla a tiempo.", "Tell the property manager so it gets scheduled in time.")}</span>
        </div>
      )}
      <ul className="cap-stats ed-stats">
        <li><b>{t(`${stats.rented} de ${stats.units}`, `${stats.rented} of ${stats.units}`)}</b><span>{t("Unidades alquiladas", "Units let")}</span><small>{free ? t(`${free} ${free === 1 ? "libre" : "libres"}`, `${free} vacant`) : t("Todas alquiladas", "All let")}</small></li>
        <li><b>{stats.rent ? eur(stats.rent, lang) : "—"}</b><span>{t(`Renta de ${month}`, `Rent for ${month}`)}</span>{stats.unpaid > 0 ? <small className="ed-bad">{t(`${eur(stats.unpaid, lang)} sin cobrar`, `${eur(stats.unpaid, lang)} unpaid`)}</small> : stats.rent ? <small>{t("Todo cobrado", "All collected")}</small> : null}</li>
        <li><b>{stats.incidents}</b><span>{t("Incidencias abiertas", "Open issues")}</span></li>
        <li><b>{stats.forSale.length}</b><span>{t("En venta", "For sale")}</span>{stats.forSale[0] && <small>{stats.forSale[0].label}{stats.forSale[0].price ? ` · ${eur(stats.forSale[0].price, lang)}` : ""}</small>}</li>
      </ul>
      <div className="ed-facts">
        <div><span>{t("Administrador de fincas", "Property manager")}</span><b>{b.admin_name ?? <span className="muted">{t("Sin anotar", "Not recorded")}</span>}</b>
          {(b.admin_phone || b.admin_email) && <small>{b.admin_phone && <a href={`tel:${b.admin_phone.replace(/[^\d+]/g, "")}`}>{b.admin_phone}</a>}{b.admin_phone && b.admin_email && " · "}{b.admin_email && <a href={`mailto:${b.admin_email}`}>{b.admin_email}</a>}</small>}</div>
        <div><span>{t("Construido", "Built")}</span><b>{b.year_built ?? "—"}</b><small className="muted">Catastro</small></div>
        <div><span>{t("Última ITE", "Last inspection")}</span><b>{b.ite_last ? `${monthYear(b.ite_last)}${b.ite_result ? ` · ${t(...RESULT[b.ite_result])}` : ""}` : <span className="muted">{t("Sin anotar", "Not recorded")}</span>}</b>
          <small className={ite.tone === "no" ? "ed-bad" : "muted"}>{ite.due ? t(`Próxima: ${monthYear(ite.due)}`, `Next: ${monthYear(ite.due)}`) : tr(ite.text, lang)}</small></div>
        <div><span>{t("Superficie gestionada", "Managed area")}</span><b>{stats.m2 ? `${stats.m2.toLocaleString(loc)} m²` : "—"}</b>
          <small className="muted">{b.units_in_parcel ? t(`${stats.units} de ${b.units_in_parcel} unidades de la finca`, `${stats.units} of ${b.units_in_parcel} units in the parcel`) : t(`${stats.units} unidades`, `${stats.units} units`)}</small></div>
      </div>
      {b.notes && <p className="ed-notes t-14">{b.notes}</p>}
      <section className="card stack ed-owner" style={{ padding: 18 }} id="propietario">
        <h2 style={{ margin: 0, fontSize: 16 }}>{t("Propietario", "Owner")}</h2>
        {owner ? <p className="t-14" style={{ margin: 0 }}>{t("De", "Owned by")} <Link href={`/panel/clientes/${owner.id}`}><b>{owner.name}</b></Link>. <span className="muted">{t("Las unidades con otro dueño se quedan con el suyo.", "Units with a different owner keep theirs.")}</span></p>
          : <p className="muted t-14" style={{ margin: 0 }}>{t("Sin cliente. Si el edificio es de un solo propietario, asígnalo y todas sus unidades pasan a él.", "No client. If one owner has the whole building, assign it and every unit goes to them.")}</p>}
        {write && <AssignClient key={owner?.id ?? "-"} buildingId={b.id} current={owner?.id ?? null} options={opts} contacts={contacts} back={`/panel/edificios/${b.id}`} />}
      </section>
      <div className="ed-sec"><h2>{t("Unidades", "Units")}</h2>{units.length > 0 && <span className="muted t-13">{t("Ordenadas por planta", "Sorted by floor")}</span>}</div>
      {units.length ? <div className="tbl-wrap"><table className="tbl stack tbl-units">
        <thead><tr><th>{t("Unidad", "Unit")}</th><th>{t("Tipo", "Type")}</th><th>{t("Superficie", "Area")}</th><th>{t("Estado", "Status")}</th><th>{t("Inquilino", "Tenant")}</th><th>{t("Renta / precio", "Rent / price")}</th></tr></thead>
        <tbody>{units.map((u) => (
          <tr key={u.id} className={u.room ? "ed-room" : undefined}>
            <td><Link className="addr" href={u.contractId ? `/panel/alquileres/${u.contractId}` : `/panel/inmuebles/${u.id}`}>{u.label}</Link></td>
            <td className="t-14" data-label={t("Tipo", "Type")}>{tr(u.type, lang)}</td>
            <td className="num" data-label={t("Superficie", "Area")}>{u.m2 ? `${u.m2} m²` : "—"}</td>
            <td data-label={t("Estado", "Status")}><span className={`chip ${u.status.tone}`}><i />{tr(u.status.text, lang)}</span></td>
            <td className="t-14" data-label={t("Inquilino", "Tenant")}>{u.tenant ?? <span className="muted">—</span>}</td>
            <td className="num" data-label={t("Renta / precio", "Rent / price")}>{money(u.amount, u.perMonth)}</td>
          </tr>
        ))}</tbody>
      </table></div> : <div className="card ed-empty"><p className="muted" style={{ margin: 0 }}>{t("Este edificio aún no tiene unidades. Añádelas desde el Catastro o une inmuebles sueltos desde su ficha.", "This building has no units yet. Add them from the Cadastre or link standalone properties from their file.")}</p></div>}
    </PanelShell>
  );
}

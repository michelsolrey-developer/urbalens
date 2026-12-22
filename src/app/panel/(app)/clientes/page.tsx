import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { EmptyState } from "@/components/panel/States";
import { IcSearch } from "@/components/panel/Icons";
import { NewClientButton } from "@/components/panel/Clients";
import { requireMembership } from "@/lib/agency/service";
import { contactOptions, countClients, listClients, prevMonth, unassigned } from "@/lib/agency/clients";
import { initials } from "@/lib/agency/clients-core";
import { can } from "@/lib/agency/roles-core";
import { eur } from "@/lib/format";
import { getLang } from "@/i18n/server";
import { localize, makeT } from "@/i18n/core";
import { monthName } from "@/lib/agency/rentals-core";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Clientes", robots: { index: false } };

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const sp = await searchParams;
  const m = await requireMembership("/panel/clientes");
  const lang = await getLang();
  const t = makeT(lang);
  const q = (sp.q ?? "").slice(0, 120);
  const write = can(m.role, "escribir");
  const [list, total, contacts, free] = await Promise.all([listClients(m.agency.id, q), countClients(m.agency.id), write ? contactOptions(m.agency.id) : [], write ? unassigned(m.agency.id) : { assets: [], buildings: [] }]);
  const prev = prevMonth();
  const add = write ? <NewClientButton contacts={contacts} free={free.assets} buildings={free.buildings} /> : undefined;
  const rep = (r: { period: string; status: string } | null, rented: number): [string, string] => {
    if (!rented) return ["", t("Sin alquileres", "No rentals")];
    if (!r) return ["", t("Sin informe aún", "No report yet")];
    const mo = monthName(r.period).split(" de ")[0];
    const Mo = mo.charAt(0).toUpperCase() + mo.slice(1);
    return r.status === "enviado" ? ["ok", t(`${Mo} enviado`, `${Mo} sent`)] : ["warn", t(`${Mo} por revisar`, `${Mo} to review`)];
  };
  return (
    <PanelShell m={m} current="/panel/clientes" title={t("Clientes", "Clients")} sub={t("Los propietarios para los que gestionas, con su cartera al día.", "The owners you manage for, with their portfolio up to date.")} actions={total ? add : undefined}>
      {!total ? (
        <div className="card ed-empty">
          <h2>{t("Separa tu cartera por cliente", "Split your portfolio by client")}</h2>
          <p className="muted">{t("Un cliente es la persona o sociedad propietaria. Asígnale sus inmuebles y edificios, y tendrás su ocupación, su renta, sus honorarios y un solo informe mensual con todo junto.", "A client is the owner, a person or a company. Assign their properties and buildings to see occupancy, rent and fees, and send one monthly report with everything.")}</p>
          {add && <div>{add}</div>}
        </div>
      ) : <>
        <div className="ed-top">
          <form action={localize("/panel/clientes", lang)} role="search" className="ed-search">
            <input className="input" type="search" name="q" defaultValue={q} placeholder={t("Buscar cliente, NIF/CIF o contacto", "Search client, tax ID or contact")} aria-label={t("Buscar clientes", "Search clients")} maxLength={120} />
          </form>
          <span className="muted t-13">{t(`${total} ${total === 1 ? "cliente" : "clientes"}`, `${total} client${total === 1 ? "" : "s"}`)}{free.assets.length + free.buildings.length > 0 && write ? t(` · ${free.assets.length + free.buildings.length} sin cliente`, ` · ${free.assets.length + free.buildings.length} without a client`) : ""}</span>
        </div>
        {!list.length ? <EmptyState icon={<IcSearch size={24} />} title={t("Ningún cliente coincide", "No client matches")} text={t(`No hay clientes con «${q}». Prueba con el nombre, el NIF/CIF o la persona de contacto.`, `No clients match “${q}”. Try the name, tax ID or contact person.`)} actions={[[t("Ver todos", "View all"), "/panel/clientes"]]} /> : (
          <div className="tbl-wrap"><table className="tbl stack tbl-clients">
            <thead><tr><th>{t("Cliente", "Client")}</th><th>{t("Cartera", "Portfolio")}</th><th>{t("Ocupación", "Occupancy")}</th><th>{t("Renta del mes", "Rent this month")}</th><th>{t("Informe", "Report")}</th></tr></thead>
            <tbody>{list.map((c) => {
              const pct = c.stats.units ? Math.round((c.stats.rented / c.stats.units) * 100) : 0;
              const [tone, label] = rep(c.report && c.report.period >= prev ? c.report : null, c.stats.rented);
              return (
                <tr key={c.id}>
                  <td><div className="cl-who"><span className={`cl-av${c.kind === "sociedad" ? " co" : ""}`} aria-hidden="true">{initials(c.name)}</span>
                    <div className="cl-name"><Link className="addr" href={`/panel/clientes/${c.id}`}>{c.name}</Link><div className="muted t-13">{c.kind === "sociedad" ? (c.taxShown ? `CIF ${c.taxShown}` : t("Sociedad", "Company")) : [t("Persona", "Person"), c.taxShown && `NIF ${c.taxShown}`].filter(Boolean).join(" · ")}</div></div></div></td>
                  <td data-label={t("Cartera", "Portfolio")}><b className="ed-n">{t(`${c.stats.units} ${c.stats.units === 1 ? "unidad" : "unidades"}`, `${c.stats.units} unit${c.stats.units === 1 ? "" : "s"}`)}</b><div className="muted t-13">{c.stats.mix}</div></td>
                  <td data-label={t("Ocupación", "Occupancy")}>{c.stats.units ? <div className="ed-occ"><span className="ed-bar" role="img" aria-label={t(`${pct} % alquilado`, `${pct}% let`)}><i style={{ width: `${pct}%` }} /></span><span className="t-14">{t(`${c.stats.rented} de ${c.stats.units}`, `${c.stats.rented} of ${c.stats.units}`)}</span></div> : <span className="muted t-14">—</span>}</td>
                  <td className="num" data-label={t("Renta del mes", "Rent this month")}>{c.stats.rent ? eur(c.stats.rent, lang) : "—"}{c.stats.unpaid > 0 && <div className="t-13 ed-bad">{t(`${eur(c.stats.unpaid, lang)} sin cobrar`, `${eur(c.stats.unpaid, lang)} unpaid`)}</div>}</td>
                  <td data-label={t("Informe", "Report")}><span className={`chip ${tone}`}><i />{label}</span></td>
                </tr>
              );
            })}</tbody>
          </table></div>
        )}
      </>}
    </PanelShell>
  );
}

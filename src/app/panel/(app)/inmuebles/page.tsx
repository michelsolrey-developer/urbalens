import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { searchAssetIds } from "@/lib/agency/search";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import type { Alert } from "@/lib/agency/alerts";
import { PanelShell } from "@/components/panel/PanelShell";
import { ProcessQueue } from "@/components/panel/ProcessQueue";
import { EmptyState } from "@/components/panel/States";
import { MoreMenu } from "@/components/panel/MoreMenu";
import { IcHome, IcSearch } from "@/components/panel/Icons";
import { refreshAlertsAction } from "@/app/panel/actions";
import { eur } from "@/lib/format";
import { getLang } from "@/i18n/server";
import { localize, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { togglePublishAction } from "@/app/panel/portal-actions";
import { assetPortals, OFF_MARKET, PORTALS, portalMissing, type PortalAsset } from "@/lib/agency/portals-core";
import { connectedPortals } from "@/lib/agency/portals";
import { countBuildings, listBuildings, type BuildingListItem } from "@/lib/agency/buildings";
import { NewBuildingButton } from "@/components/panel/Buildings";
import { clientOptions } from "@/lib/agency/clients";
import type { Lang } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Portfolio" : "Cartera", robots: { index: false } };
}

const OP: Record<string, [string, string]> = { venta: ["Venta", "Sale"], alquiler: ["Alquiler", "Rental"], alquiler_temporada: ["Temporada", "Seasonal"] };
const LEVEL: Record<string, [string, string, string]> = { red: ["no", "Bloqueante", "Blocking"], amber: ["warn", "Atención", "Attention"], green: ["ok", "Listo", "Ready"], unknown: ["", "Sin informe", "No report"] };
const STATUS: Record<string, [string, string]> = { pendiente: ["En cola", "Queued"], generando: ["Generando informe…", "Generating report…"], listo: ["Informe listo", "Report ready"], error: ["Error", "Error"] };

type Row = { id: string; external_ref: string | null; title: string | null; address: string | null; ref_catastral: string | null; floor: string | null; door: string | null; operation: string | null; price: number | null; report_status: string; alert_level: string; alerts: Alert[]; updated_at: string } & Pick<PortalAsset, "property_type" | "bedrooms" | "bathrooms" | "market_status" | "publish_portals" | "listing" | "portals">;

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ q?: string; nivel?: string; op?: string; portales?: string; ver?: string }> }) {
  const m = await requireMembership("/panel");
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const db = createAdminClient();
  let q = db.from("agency_assets").select("id, external_ref, title, address, ref_catastral, floor, door, operation, price, report_status, alert_level, alerts, updated_at, property_type, bedrooms, bathrooms, market_status, publish_portals, portals, listing").eq("agency_id", m.agency.id).order("updated_at", { ascending: false }).limit(500);
  if (sp.nivel && ["red", "amber", "green", "unknown"].includes(sp.nivel)) q = q.eq("alert_level", sp.nivel);
  if (sp.op && OP[sp.op]) q = q.eq("operation", sp.op);
  if (sp.portales === "1") q = q.eq("publish_portals", true);
  // Búsqueda común del panel: dirección, título, referencias, barrio, distrito y contactos vinculados.
  if (sp.q?.trim()) { const { ids } = await searchAssetIds(m.agency.id, sp.q); q = q.in("id", ids.length ? ids.slice(0, 500) : ["00000000-0000-0000-0000-000000000000"]); }
  const byBuilding = sp.ver === "edificios";
  const [{ data: rows }, { data: all }, nBuildings, buildings, clients] = await Promise.all([
    byBuilding ? Promise.resolve({ data: [] }) : q,
    db.from("agency_assets").select("alert_level, report_status, operation").eq("agency_id", m.agency.id),
    countBuildings(m.agency.id),
    byBuilding ? listBuildings(m.agency.id, sp.q) : Promise.resolve([] as BuildingListItem[]),
    clientOptions(m.agency.id),
  ]);
  const list = (rows ?? []) as unknown as Row[];
  // Fotos por inmueble (para saber si ya se puede publicar).
  const { data: photoRows } = list.length ? await db.from("agency_files").select("asset_id").eq("agency_id", m.agency.id).eq("category", "foto").neq("status", "pendiente").in("asset_id", list.map((a) => a.id)) : { data: [] as { asset_id: string }[] };
  const connected = list.some((a) => a.publish_portals) ? await connectedPortals(m.agency.id) : [];
  const photos = new Map<string, number>();
  for (const f of photoRows ?? []) photos.set(f.asset_id as string, (photos.get(f.asset_id as string) ?? 0) + 1);
  const stats = all ?? [];
  const pending = stats.filter((a) => a.report_status === "pendiente" || a.report_status === "generando").length;
  // Filtros como enlaces: cada botón cambia un parámetro y conserva los demás; pulsar el activo lo quita.
  const nivel = sp.nivel && LEVEL[sp.nivel] ? sp.nivel : "";
  const op = sp.op && OP[sp.op] ? sp.op : "";
  const href = (patch: Record<string, string>) => {
    const p = new URLSearchParams();
    const next = { q: sp.q?.trim() ?? "", nivel, op, portales: sp.portales === "1" ? "1" : "", ...patch };
    for (const [k, v] of Object.entries(next)) if (v) p.set(k, v);
    const qs = p.toString();
    return qs ? `/panel/inmuebles?${qs}` : "/panel/inmuebles";
  };
  const byLevel = (l: string) => stats.filter((a) => (a.alert_level ?? "unknown") === l).length;
  const ops = Object.keys(OP).filter((o) => stats.some((a) => a.operation === o));

  return (
    <PanelShell m={m} current="/panel/inmuebles" actions={byBuilding ? <>
      <NewBuildingButton clients={clients} />
      <Link className="btn ghost" href="/panel/inmuebles/nuevo">{t("Añadir inmueble", "Add property")}</Link>
    </> : stats.length ? <>
      <Link className="btn acc" href="/panel/inmuebles/nuevo">{t("Añadir inmueble", "Add property")}</Link>
      <NewBuildingButton primary={false} clients={clients} />
      <form action={refreshAlertsAction} className="more-form">
        <MoreMenu label={t("Más acciones de la cartera", "More portfolio actions")}>
          <button type="submit" role="menuitem">{t("Recalcular alertas", "Recalculate alerts")}</button>
        </MoreMenu>
      </form>
    </> : undefined}>
      <ProcessQueue pending={pending} />
      {(stats.length > 0 || byBuilding) && <div className="ed-top">
        <nav className="ed-seg" aria-label={t("Ver la cartera por", "View portfolio by")}>
          <Link href="/panel/inmuebles" aria-current={byBuilding ? undefined : "page"}>{t("Unidades", "Units")} <b>{stats.length}</b></Link>
          <Link href="/panel/inmuebles?ver=edificios" aria-current={byBuilding ? "page" : undefined}>{t("Edificios", "Buildings")} <b>{nBuildings}</b></Link>
        </nav>
        {byBuilding && nBuildings > 0 && <form action={localize("/panel/inmuebles", lang)} role="search" className="ed-search">
          <input type="hidden" name="ver" value="edificios" />
          <input className="input" type="search" name="q" defaultValue={sp.q ?? ""} placeholder={t("Buscar edificio, calle o referencia catastral", "Search building, street or cadastral reference")} aria-label={t("Buscar edificios", "Search buildings")} />
        </form>}
      </div>}
      {byBuilding ? <BuildingsTable list={buildings} total={nBuildings} q={sp.q ?? ""} lang={lang} clients={clients} /> : stats.length === 0 ? (
        <EmptyState icon={<IcHome size={24} />} title={t("Empieza por tu cartera", "Start with your portfolio")} text={t("Importa la exportación de tu CRM o añade un inmueble. Generamos el informe de cada uno y te avisamos de lo que falta o caduca.", "Import your CRM export or add a property. We generate a report for each one and alert you to anything missing or expiring.")}
          actions={[[t("Importar del CRM", "Import from CRM"), "/panel/importar"], [t("Añadir un inmueble", "Add a property"), "/panel/inmuebles/nuevo"]]} />
      ) : (
        <>
          <div className="inm-bar">
            <form action={localize("/panel/inmuebles", lang)} role="search">
              <input className="input" type="search" name="q" defaultValue={sp.q ?? ""} placeholder={t("Buscar por dirección, barrio, referencia o contacto", "Search by address, area, reference or contact")} aria-label={t("Buscar inmuebles", "Search properties")} />
              {nivel && <input type="hidden" name="nivel" value={nivel} />}
              {op && <input type="hidden" name="op" value={op} />}
              {sp.portales === "1" && <input type="hidden" name="portales" value="1" />}
            </form>
            <nav className="chips inm-chips" aria-label={t("Filtrar inmuebles", "Filter properties")}>
              <Link className={`chip${nivel ? "" : " on"}`} href={href({ nivel: "" })} aria-current={nivel ? undefined : "true"}>{t("Todos", "All")} <b>{stats.length}</b></Link>
              {(["red", "amber", "green", "unknown"] as const).map((l) => {
                const on = nivel === l; const n = byLevel(l);
                return <Link key={l} className={`chip${on ? " on" : ""}`} href={href({ nivel: on ? "" : l })} aria-current={on ? "true" : undefined}>
                  {l !== "unknown" && <span className={`dot ${l}`} aria-hidden="true" />}{t(LEVEL[l][1], LEVEL[l][2])} <b>{n}</b></Link>;
              })}
              <span className="inm-sep" aria-hidden="true" />
              {ops.length > 1 && ops.map((o) => { const on = op === o; return <Link key={o} className={`chip${on ? " on" : ""}`} href={href({ op: on ? "" : o })} aria-current={on ? "true" : undefined}>{t(...OP[o])}</Link>; })}
              <Link className={`chip${sp.portales === "1" ? " on" : ""}`} href={href({ portales: sp.portales === "1" ? "" : "1" })} aria-current={sp.portales === "1" ? "true" : undefined}>{t("En portales", "On portals")}</Link>
            </nav>
          </div>
          {list.length ? <div className="tbl-wrap">
            <table className="tbl stack tbl-assets">
              <thead><tr><th>{t("Inmueble", "Property")}</th><th>{t("Operación", "Transaction")}</th><th>{t("Precio", "Price")}</th><th>{t("Estado", "Status")}</th><th>{t("Lo más urgente", "Most urgent")}</th><th>{t("Portales", "Portals")}</th></tr></thead>
              <tbody>{list.map((a) => {
                const [cls, les, len] = LEVEL[a.alert_level] ?? LEVEL.unknown;
                const label = t(les, len);
                const top = a.alerts[0];
                return (
                  <tr key={a.id}>
                    <td><Link className="addr" href={`/panel/inmuebles/${a.id}`}>{a.title || a.address || a.ref_catastral}</Link>
                      <div className="muted t-13 inm-sub">{[a.title ? a.address : null, a.floor && `${t("Planta", "Floor")} ${a.floor}`, a.door && `${t("Puerta", "Door")} ${a.door}`, a.external_ref && `Ref. ${a.external_ref}`].filter(Boolean).join(" · ")}</div></td>
                    <td>{t(...(OP[a.operation ?? "venta"] ?? OP.venta))}</td>
                    <td className="num">{a.price ? (a.operation === "venta" ? eur(Number(a.price), lang) : `${eur(Number(a.price), lang)}${t("/mes", "/mo")}`) : "—"}</td>
                    <td><span className={`chip ${a.report_status === "listo" ? cls : a.report_status === "error" ? "no" : ""}`}><i />{a.report_status === "listo" ? label : STATUS[a.report_status] ? t(...STATUS[a.report_status]) : a.report_status}</span></td>
                    <td className="t-13">{top ? <span><span className={`dot ${top.level}`} style={{ marginRight: 6 }} />{tr(top.text, lang)}</span> : <span className="muted">{a.report_status === "listo" ? t("Todo en regla", "All in order") : a.report_status === "error" ? t("Revisa el informe", "Check the report") : t("Cuando acabe el informe", "When the report is done")}</span>}{a.alerts.length > 1 && <span className="muted"> · +{a.alerts.length - 1}</span>}</td>
                    <td className="pr-cell">{(() => {
                      const missing = portalMissing({ ...a, price: a.price ? Number(a.price) : null, m2: null, postcode: null, features: [] } as unknown as PortalAsset, photos.get(a.id) ?? 0);
                      const off = OFF_MARKET.includes(a.market_status ?? "disponible");
                      return (
                        <form action={togglePublishAction}>
                          <input type="hidden" name="id" value={a.id} />
                          <input type="hidden" name="on" value={a.publish_portals ? "0" : "1"} />
                          {a.publish_portals
                            ? <>{off ? <span className="chip"><i />{t("Fuera", "Off")}</span> : missing.length ? <Link className="chip warn" href={`/panel/inmuebles/${a.id}#portales`} title={missing.map((x) => tr(x, lang)).join(" · ")}><i />{t("Faltan datos", "Missing data")}</Link> : (() => { const on = assetPortals(a.portals, connected); return on.length
                                  ? <span className="pt-tags" title={on.map((p) => PORTALS[p].name).join(" · ")}>{on.map((p) => <i key={p}>{PORTALS[p].short}</i>)}</span>
                                  : <Link className="chip warn" href="/panel/ajustes/portales"><i />{t("Sin portales", "No portals")}</Link>; })()}
                                <button className="as-link t-13" type="submit">{t("Quitar", "Remove")}</button></>
                            : missing.length
                              ? <Link className="inm-fix" href={`/panel/inmuebles/${a.id}#portales`}>{t("Completar datos", "Complete details")}
                                  <small>{t(`Faltan ${missing.length}`, `${missing.length} missing`)}: {missing.map((x) => { const s = tr(x, lang); return s.charAt(0).toLowerCase() + s.slice(1); }).join(", ")}</small></Link>
                              : <button className="btn ghost sm" type="submit">{t("Publicar", "Publish")}</button>}
                        </form>
                      );
                    })()}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div> : <EmptyState icon={<IcSearch size={24} />} title={t("Ningún inmueble coincide con el filtro", "No property matches the filter")} text={t("Prueba con otra dirección, referencia o estado.", "Try another address, reference or status.")} actions={[[t("Quitar filtros", "Clear filters"), "/panel/inmuebles"]]} />}
        </>
      )}
    </PanelShell>
  );
}

function BuildingsTable({ list, total, q, lang, clients }: { list: BuildingListItem[]; total: number; q: string; lang: Lang; clients: { id: string; name: string }[] }) {
  const t = makeT(lang);
  if (!total) return (
    <div className="card ed-empty">
      <h2>{t("Agrupa tu cartera por edificios", "Group your portfolio by building")}</h2>
      <p className="muted">{t("Pega la referencia catastral de una finca y traemos del Catastro todas sus unidades: viviendas, locales, garajes y trasteros. Verás la ocupación, la renta y la ITE de cada edificio de un vistazo.", "Paste a parcel's cadastral reference and we bring every unit from the Cadastre: flats, shops, parking and storage. See each building's occupancy, rent and inspection at a glance.")}</p>
      <div><NewBuildingButton clients={clients} /></div>
    </div>
  );
  if (!list.length) return <EmptyState icon={<IcSearch size={24} />} title={t("Ningún edificio coincide", "No building matches")} text={t(`No hay edificios con «${q}». Prueba con la calle o la referencia catastral.`, `No buildings match “${q}”. Try the street or the cadastral reference.`)} actions={[[t("Ver todos", "View all"), "/panel/inmuebles?ver=edificios"]]} />;
  return (
    <div className="tbl-wrap"><table className="tbl stack tbl-buildings">
      <thead><tr><th>{t("Edificio", "Building")}</th><th>{t("Unidades", "Units")}</th><th>{t("Ocupación", "Occupancy")}</th><th>{t("Renta del mes", "Rent this month")}</th><th>ITE</th></tr></thead>
      <tbody>{list.map((b) => {
        const place = b.address?.startsWith(`${b.name}, `) ? b.address.slice(b.name.length + 2) : null;
        const pct = b.stats.units ? Math.round((b.stats.rented / b.stats.units) * 100) : 0;
        return (
          <tr key={b.id}>
            <td><Link className="addr" href={`/panel/edificios/${b.id}`}>{b.name}</Link><div className="muted t-13">{[place, b.year_built].filter(Boolean).join(" · ") || (b.parcel_ref ? `${t("Finca", "Parcel")} ${b.parcel_ref}` : "")}</div></td>
            <td data-label={t("Unidades", "Units")}><b className="ed-n">{b.stats.units}</b>{b.stats.mix.length > 0 && <div className="ed-mix">{b.stats.mix.map((x) => <span key={x}>{x}</span>)}</div>}</td>
            <td data-label={t("Ocupación", "Occupancy")}><div className="ed-occ"><span className="ed-bar" role="img" aria-label={t(`${pct} % alquilado`, `${pct}% let`)}><i style={{ width: `${pct}%` }} /></span><span className="t-14">{t(`${b.stats.rented} de ${b.stats.units}`, `${b.stats.rented} of ${b.stats.units}`)}</span></div></td>
            <td className="num" data-label={t("Renta del mes", "Rent this month")}>{b.stats.rent ? eur(b.stats.rent, lang) : "—"}</td>
            <td data-label="ITE"><span className={`chip ${b.ite.tone}`}><i />{tr(b.ite.text, lang)}</span></td>
          </tr>
        );
      })}</tbody>
    </table></div>
  );
}

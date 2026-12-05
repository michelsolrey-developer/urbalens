import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { searchAssetIds } from "@/lib/agency/search";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireMembership } from "@/lib/agency/service";
import type { Alert } from "@/lib/agency/alerts";
import { PanelShell } from "@/components/panel/PanelShell";
import { ProcessQueue } from "@/components/panel/ProcessQueue";
import { EmptyState } from "@/components/panel/States";
import { IcHome, IcSearch } from "@/components/panel/Icons";
import { refreshAlertsAction } from "@/app/panel/actions";
import { eur } from "@/lib/format";
import { getLang } from "@/i18n/server";
import { localize, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { togglePublishAction } from "@/app/panel/portal-actions";
import { assetPortals, OFF_MARKET, PORTALS, portalMissing, type PortalAsset } from "@/lib/agency/portals-core";
import { connectedPortals } from "@/lib/agency/portals";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Portfolio" : "Cartera", robots: { index: false } };
}

const OP: Record<string, [string, string]> = { venta: ["Venta", "Sale"], alquiler: ["Alquiler", "Rental"], alquiler_temporada: ["Temporada", "Seasonal"] };
const LEVEL: Record<string, [string, string, string]> = { red: ["no", "Bloqueante", "Blocking"], amber: ["warn", "Atención", "Attention"], green: ["ok", "Listo", "Ready"], unknown: ["", "Sin informe", "No report"] };
const STATUS: Record<string, [string, string]> = { pendiente: ["En cola", "Queued"], generando: ["Generando…", "Generating…"], listo: ["Informe listo", "Report ready"], error: ["Error", "Error"] };

type Row = { id: string; external_ref: string | null; title: string | null; address: string | null; ref_catastral: string | null; floor: string | null; door: string | null; operation: string | null; price: number | null; report_status: string; alert_level: string; alerts: Alert[]; updated_at: string } & Pick<PortalAsset, "property_type" | "bedrooms" | "bathrooms" | "market_status" | "publish_portals" | "listing" | "portals">;

export default async function PanelPage({ searchParams }: { searchParams: Promise<{ q?: string; nivel?: string; op?: string; portales?: string }> }) {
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
  const [{ data: rows }, { data: all }] = await Promise.all([
    q,
    db.from("agency_assets").select("alert_level, report_status, alerts").eq("agency_id", m.agency.id),
  ]);
  const list = (rows ?? []) as unknown as Row[];
  // Fotos por inmueble (para saber si ya se puede publicar).
  const { data: photoRows } = list.length ? await db.from("agency_files").select("asset_id").eq("agency_id", m.agency.id).eq("category", "foto").neq("status", "pendiente").in("asset_id", list.map((a) => a.id)) : { data: [] as { asset_id: string }[] };
  const connected = list.some((a) => a.publish_portals) ? await connectedPortals(m.agency.id) : [];
  const photos = new Map<string, number>();
  for (const f of photoRows ?? []) photos.set(f.asset_id as string, (photos.get(f.asset_id as string) ?? 0) + 1);
  const stats = all ?? [];
  const pending = stats.filter((a) => a.report_status === "pendiente" || a.report_status === "generando").length;

  return (
    <PanelShell m={m} current="/panel/inmuebles">
      <ProcessQueue pending={pending} />
      {stats.length === 0 ? (
        <EmptyState icon={<IcHome size={24} />} title={t("Empieza por tu cartera", "Start with your portfolio")} text={t("Importa la exportación de tu CRM o añade un inmueble. Generamos el informe de cada uno y te avisamos de lo que falta o caduca.", "Import your CRM export or add a property. We generate a report for each one and alert you to anything missing or expiring.")}
          actions={[[t("Importar del CRM", "Import from CRM"), "/panel/importar"], [t("Añadir un inmueble", "Add a property"), "/panel/inmuebles/nuevo"]]} />
      ) : (
        <>
          <form className="toolbar" action={localize("/panel/inmuebles", lang)}>
            <input className="input" name="q" defaultValue={sp.q ?? ""} placeholder={t("Buscar por dirección, barrio, referencia, título o contacto", "Search by address, area, reference, title or contact")} aria-label={t("Buscar inmuebles", "Search properties")} />
            <select className="input" name="nivel" defaultValue={sp.nivel ?? ""} aria-label={t("Estado", "Status")} style={{ flex: "0 1 180px" }}><option value="">{t("Todos los estados", "All statuses")}</option><option value="red">{t("Bloqueante", "Blocking")}</option><option value="amber">{t("Atención", "Attention")}</option><option value="green">{t("Listo", "Ready")}</option><option value="unknown">{t("Sin informe", "No report")}</option></select>
            <select className="input" name="op" defaultValue={sp.op ?? ""} aria-label={t("Operación", "Transaction")} style={{ flex: "0 1 160px" }}><option value="">{t("Venta y alquiler", "Sale and rental")}</option><option value="venta">{t("Venta", "Sale")}</option><option value="alquiler">{t("Alquiler", "Rental")}</option><option value="alquiler_temporada">{t("Temporada", "Seasonal")}</option></select>
            <label className="crm-check pr-filter"><input type="checkbox" name="portales" value="1" defaultChecked={sp.portales === "1"} /> {t("En portales", "On portals")}</label>
            <button className="btn ghost" type="submit">{t("Filtrar", "Filter")}</button>
          </form>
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
                      <div className="muted t-13">{[a.title ? a.address : null, a.floor && `${t("Planta", "Floor")} ${a.floor}`, a.door && `${t("Puerta", "Door")} ${a.door}`, a.external_ref && `Ref. ${a.external_ref}`].filter(Boolean).join(" · ")}</div></td>
                    <td>{t(...(OP[a.operation ?? "venta"] ?? OP.venta))}</td>
                    <td className="num">{a.price ? (a.operation === "venta" ? eur(Number(a.price), lang) : `${eur(Number(a.price), lang)}${t("/mes", "/mo")}`) : "—"}</td>
                    <td><span className={`chip ${a.report_status === "listo" ? cls : a.report_status === "error" ? "no" : ""}`}><i />{a.report_status === "listo" ? label : STATUS[a.report_status] ? t(...STATUS[a.report_status]) : a.report_status}</span></td>
                    <td className="t-13">{top ? <span><span className={`dot ${top.level}`} style={{ marginRight: 6 }} />{tr(top.text, lang)}</span> : <span className="muted">—</span>}{a.alerts.length > 1 && <span className="muted"> · +{a.alerts.length - 1}</span>}</td>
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
                            : <button className="btn ghost sm" type="submit" title={missing.length ? `${t("Falta", "Missing")}: ${missing.map((x) => tr(x, lang)).join(" · ")}` : undefined}>{t("Publicar", "Publish")}</button>}
                        </form>
                      );
                    })()}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div> : <EmptyState icon={<IcSearch size={24} />} title={t("Ningún inmueble coincide con el filtro", "No property matches the filter")} text={t("Prueba con otra dirección, referencia o estado.", "Try another address, reference or status.")} actions={[[t("Quitar filtros", "Clear filters"), "/panel/inmuebles"]]} />}
          <form action={refreshAlertsAction} style={{ marginTop: 12 }}><button className="btn ghost" type="submit">{t("Recalcular alertas", "Recalculate alerts")}</button> <span className="muted t-13">{t("Las caducidades se recalculan cada vez que cambias un expediente.", "Expiry dates are recalculated whenever you change a file.")}</span></form>
        </>
      )}
    </PanelShell>
  );
}

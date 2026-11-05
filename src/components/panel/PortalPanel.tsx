"use client";
import { useState } from "react";
import Link from "@/i18n/Link";
import { useLRouter as useRouter, useLang, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { savePortalDataAction } from "@/app/panel/portal-actions";
import { FEATURES, MARKET_STATUS, OFF_MARKET, PORTALS, PROPERTY_TYPES, portalMissing, type PortalId, type Feature, type MarketStatus, type PortalAsset, type PropertyType } from "@/lib/agency/portals-core";

export type PortalFields = { property_type: PropertyType | null; bedrooms: number | null; bathrooms: number | null; postcode: string | null; features: string[]; market_status: MarketStatus; publish_portals: boolean; portals: PortalId[] | null };

const MISSING_EN: Record<string, string> = { "Anuncio aprobado": "Approved listing", "Descripción del anuncio": "Listing description", Precio: "Price", "Tipo de inmueble": "Property type", Habitaciones: "Bedrooms", Baños: "Bathrooms", "Al menos una foto": "At least one photo" };
const num = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.min(50, Math.round(Number(v)))));

/**
 * Datos que piden los portales y «Publicar en portales». Rellena con lo que ya sabemos (tipo por la
 * planta y el uso en Catastro, código postal por la dirección) y dice qué falta para salir publicado.
 */
export function PortalPanel({ assetId, initial, suggested, asset, photos, feedReady, portals }: {
  portals: { portal: PortalId; connected: boolean }[];
  assetId: string; initial: PortalFields; suggested: { property_type: PropertyType | null; postcode: string | null };
  asset: Pick<PortalAsset, "price" | "listing" | "operation">; photos: number; feedReady: boolean;
}) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const [f, setF] = useState<PortalFields>({ ...initial, property_type: initial.property_type ?? suggested.property_type, postcode: initial.postcode ?? suggested.postcode });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: boolean; text: string } | null>(null);
  const set = (p: Partial<PortalFields>) => { setF((x) => ({ ...x, ...p })); setMsg(null); };
  const L = <T extends { es: string; en: string }>(x: T) => (lang === "en" ? x.en : x.es);
  const missing = portalMissing({ ...(asset as PortalAsset), ...f, features: f.features } as PortalAsset, photos);
  const live = f.publish_portals && !missing.length;
  const dirty = JSON.stringify(f) !== JSON.stringify(initial);
  const suggestedType = !initial.property_type && suggested.property_type && f.property_type === suggested.property_type;
  const suggestedPc = !initial.postcode && suggested.postcode && f.postcode === suggested.postcode;

  async function save() {
    setBusy(true); setMsg(null);
    const r = await savePortalDataAction(assetId, f);
    setBusy(false);
    if (r.error) { setMsg({ text: tr(r.error, lang) }); return; }
    setMsg({ ok: true, text: t("Guardado.", "Saved.") });
    router.refresh();
  }

  return (
    <section className="card auto-card" id="portales">
      <div className="auto-head">
        <div><div className="eyebrow">{t("Publicación", "Publishing")}</div><h2>{t("Portales", "Portals")}</h2></div>
        {initial.publish_portals && (OFF_MARKET.includes(initial.market_status) ? <span className="chip"><i />{t("Fuera de portales", "Off portals")}</span>
          : live && !dirty ? <span className="chip ok"><i />{feedReady ? t("En el feed", "In the feed") : t("Listo para publicar", "Ready to publish")}</span>
          : <span className="chip warn"><i />{t("Faltan datos", "Missing data")}</span>)}
      </div>
      <div className="pt-grid">
        <label className="field"><span>{t("Tipo", "Type")}{suggestedType && <small className="pt-sug">{t("sugerido", "suggested")}</small>}</span>
          <select className="input" value={f.property_type ?? ""} onChange={(e) => set({ property_type: (e.target.value || null) as PropertyType | null })}>
            <option value="">—</option>
            {(Object.keys(PROPERTY_TYPES) as PropertyType[]).map((k) => <option key={k} value={k}>{L(PROPERTY_TYPES[k])}</option>)}
          </select>
        </label>
        <label className="field">{t("Habitaciones", "Bedrooms")}<input className="input" inputMode="numeric" value={f.bedrooms ?? ""} onChange={(e) => set({ bedrooms: num(e.target.value) })} /></label>
        <label className="field">{t("Baños", "Bathrooms")}<input className="input" inputMode="numeric" value={f.bathrooms ?? ""} onChange={(e) => set({ bathrooms: num(e.target.value) })} /></label>
        <label className="field"><span>{t("Código postal", "Postcode")}{suggestedPc && <small className="pt-sug">{t("sugerido", "suggested")}</small>}</span><input className="input" inputMode="numeric" maxLength={5} value={f.postcode ?? ""} onChange={(e) => set({ postcode: e.target.value.replace(/\D/g, "").slice(0, 5) || null })} /></label>
        <label className="field">{t("Estado", "Status")}
          <select className="input" value={f.market_status} onChange={(e) => set({ market_status: e.target.value as MarketStatus })}>
            {(Object.keys(MARKET_STATUS) as MarketStatus[]).map((k) => <option key={k} value={k}>{L(MARKET_STATUS[k])}</option>)}
          </select>
        </label>
      </div>
      <fieldset className="pt-feats"><legend>{t("Características", "Features")}</legend>
        {(Object.keys(FEATURES) as Feature[]).map((k) => (
          <label key={k}><input type="checkbox" checked={f.features.includes(k)} onChange={(e) => set({ features: e.target.checked ? [...f.features, k] : f.features.filter((x) => x !== k) })} />{L(FEATURES[k])}</label>
        ))}
      </fieldset>
      <label className="crm-check pt-pub"><input type="checkbox" checked={f.publish_portals} onChange={(e) => set({ publish_portals: e.target.checked })} /> <b>{t("Publicar en portales", "Publish on portals")}</b></label>
      {f.publish_portals && (
        <fieldset className="pt-portals"><legend>{t("Dónde publicar", "Where to publish")}</legend>
          {portals.map(({ portal: p, connected: on }) => {
            // Sin elección guardada: todos los conectados.
            const checked = on && (f.portals === null || f.portals.includes(p));
            const all = portals.filter((x) => x.connected).map((x) => x.portal);
            return (
              <label key={p} className={on ? undefined : "off"}>
                <input type="checkbox" disabled={!on} checked={checked}
                  onChange={(e) => { const cur = f.portals ?? all; set({ portals: e.target.checked ? [...cur.filter((x) => x !== p), p] : cur.filter((x) => x !== p) }); }} />
                <span>{PORTALS[p].name}</span>
                {!on && <Link href="/panel/ajustes/portales" className="t-12">{t("Conectar", "Connect")}</Link>}
              </label>
            );
          })}
        </fieldset>
      )}
      {f.publish_portals && (missing.length
        ? <p className="pt-missing">{t("Para salir publicado falta:", "To be published it still needs:")} {missing.map((x) => (lang === "en" ? MISSING_EN[x] ?? tr(x, lang) : x)).join(" · ")}.</p>
        : portals.some((x) => x.connected) && f.portals !== null && !portals.some((x) => x.connected && f.portals!.includes(x.portal))
          ? <p className="pt-missing">{t("Marca al menos un portal para publicarlo.", "Tick at least one portal to publish it.")}</p>
        : !portals.some((x) => x.connected)
          ? <p className="pt-missing">{t("Listo, pero aún no hay portales conectados.", "Ready, but no portals are connected yet.")} <Link href="/panel/ajustes/portales">{t("Conéctalos en Ajustes · Portales", "Connect them in Settings · Portals")}</Link>.</p>
          : <p className="muted pt-ok">{t("Listo: saldrá en los portales marcados en su próxima actualización.", "Ready: it will appear on the ticked portals at their next update.")}</p>)}
      <div className="auto-actions">
        <button className="btn acc" type="button" disabled={busy || !dirty} onClick={save}>{busy ? t("Guardando…", "Saving…") : t("Guardar", "Save")}</button>
        {msg && <span className={msg.ok ? "ok-msg" : "error"} role={msg.ok ? "status" : "alert"}>{msg.text}</span>}
      </div>
      <p className="muted t-12" style={{ margin: 0 }}>{t("Al marcarlo vendido, alquilado o retirado sale de los portales. Las fotos se publican en el orden de la galería (la portada primero).", "Marking it sold, let or withdrawn takes it off the portals. Photos are published in gallery order (cover first).")}</p>
    </section>
  );
}

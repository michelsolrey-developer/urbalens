"use client";

import { useActionState, useEffect, useId, useMemo, useState } from "react";
import { useT } from "@/i18n/client";
import { Modal } from "./Modal";
import { IcWrench } from "./Icons";
import { saveSupplierAction, toggleSupplierAction } from "@/app/panel/supplier-actions";
import type { ActionState } from "@/app/panel/actions";

export type SupplierRow = {
  id: string; name: string; company: string | null; trades: string[]; zones: string[]; phone: string | null; email: string | null;
  preferred_channel: "enlace" | "whatsapp" | "email"; callout_fee: number | null; notes: string | null;
  rating: number | null; jobs_done: number; active: boolean;
};

const CHANNEL: Record<SupplierRow["preferred_channel"], [string, string]> = {
  enlace: ["Enlace", "Link"], whatsapp: ["WhatsApp", "WhatsApp"], email: ["Correo", "Email"],
};
const VIA: Record<SupplierRow["preferred_channel"], [string, string]> = {
  enlace: ["Avisos por enlace", "Notified by link"], whatsapp: ["Avisos por WhatsApp", "Notified on WhatsApp"], email: ["Avisos por correo", "Notified by email"],
};
/** +34612345678 → 612 34 56 78; otros prefijos se dejan tal cual. */
const phone = (p: string) => (/^\+34\d{9}$/.test(p) ? p.slice(3).replace(/(\d{3})(\d{2})(\d{2})(\d{2})/, "$1 $2 $3 $4") : p);

/** Lista de proveedores con filtro por oficio, y alta y edición en un modal. */
export function SupplierBoard({ rows, trades, canWrite }: { rows: SupplierRow[]; trades: Record<string, string>; canWrite: boolean }) {
  const t = useT();
  const [editing, setEditing] = useState<SupplierRow | "new" | null>(null);
  const [trade, setTrade] = useState<string>("");
  const [notice, setNotice] = useState<string | null>(null);
  const used = useMemo(() => Object.keys(trades).filter((k) => rows.some((r) => r.trades.includes(k))), [rows, trades]);
  const list = trade ? rows.filter((r) => r.trades.includes(trade)) : rows;
  const groups: [string, SupplierRow[]][] = [[t("Activos", "Active"), list.filter((r) => r.active)], [t("Pausados", "Paused"), list.filter((r) => !r.active)]];
  const close = (msg?: string) => { setEditing(null); if (msg) setNotice(msg); };

  if (!rows.length) {
    return (
      <>
        <div className="card empty">
          <span className="empty-ic"><IcWrench size={24} /></span>
          <h2>{t("Aún no tienes proveedores", "No suppliers yet")}</h2>
          <p>{t("Añade a los fontaneros, electricistas y cerrajeros con los que trabajas. Urbalens te sugerirá el adecuado para cada incidencia según su oficio y su zona.", "Add the plumbers, electricians and locksmiths you work with. Urbalens will suggest the right one for each issue by trade and area.")}</p>
          {canWrite && <div className="empty-actions"><button type="button" className="btn acc" onClick={() => setEditing("new")}>{t("Añadir proveedor", "Add supplier")}</button></div>}
        </div>
        <SupplierModal editing={editing} trades={trades} onClose={close} />
      </>
    );
  }

  return (
    <>
      <div className="sp-bar">
        <div className="sp-filter" role="group" aria-label={t("Filtrar por oficio", "Filter by trade")}>
          <button type="button" className={trade ? "" : "on"} aria-pressed={!trade} onClick={() => setTrade("")}>{t("Todos", "All")} <span>{rows.length}</span></button>
          {used.map((k) => (
            <button key={k} type="button" className={trade === k ? "on" : ""} aria-pressed={trade === k} onClick={() => setTrade(k)}>
              {trades[k]} <span>{rows.filter((r) => r.trades.includes(k)).length}</span>
            </button>
          ))}
        </div>
        {canWrite && <button type="button" className="btn acc" onClick={() => setEditing("new")}>{t("Añadir proveedor", "Add supplier")}</button>}
      </div>
      {notice && <p className="ok-msg" role="status">{notice}</p>}

      <div className="card sel-table-wrap">
        <table className="sel-table rt-table sp-table">
          <thead>
            <tr>
              <th scope="col">{t("Proveedor", "Supplier")}</th>
              <th scope="col">{t("Oficios y zona", "Trades and area")}</th>
              <th scope="col">{t("Contacto", "Contact")}</th>
              <th scope="col">{t("Trabajos", "Jobs")}</th>
              {canWrite && <th scope="col"><span className="sr-only">{t("Acciones", "Actions")}</span></th>}
            </tr>
          </thead>
          {groups.map(([label, items]) => items.length > 0 && (
            <tbody key={label}>
              <tr className="sp-grp"><th colSpan={canWrite ? 5 : 4} scope="colgroup">{label} <span>{items.length}</span></th></tr>
              {items.map((r) => (
                <tr key={r.id} className={r.active ? "" : "sp-off"}>
                  <th scope="row" data-label={t("Proveedor", "Supplier")}>
                    <span className="sp-name">{r.name}</span>
                    {r.company && <span className="sp-sub">{r.company}</span>}
                  </th>
                  <td data-label={t("Oficios y zona", "Trades and area")}>
                    <span className="sp-main">{r.trades.map((k) => trades[k] ?? k).join(", ")}</span>
                    <span className="sp-sub">{r.zones.length ? r.zones.join(", ") : t("Cualquier zona", "Any area")}</span>
                  </td>
                  <td data-label={t("Contacto", "Contact")}>
                    <span className="sp-main">{r.phone ? phone(r.phone) : r.email ?? "—"}</span>
                    <span className="sp-sub">{t(...VIA[r.preferred_channel])}</span>
                  </td>
                  <td data-label={t("Trabajos", "Jobs")}>
                    {r.jobs_done ? <><span className="sp-main">{r.jobs_done}</span>{r.rating != null && <span className="sp-sub">★ {r.rating.toLocaleString("es-ES", { maximumFractionDigits: 1 })}</span>}</> : <span className="sp-sub">{t("Ninguno aún", "None yet")}</span>}
                  </td>
                  {canWrite && (
                    <td className="sp-act">
                      <button type="button" className="btn ghost sm" onClick={() => setEditing(r)} aria-label={`${t("Editar", "Edit")} ${r.name}`}>{t("Editar", "Edit")}</button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
      <SupplierModal editing={editing} trades={trades} onClose={close} />
    </>
  );
}

function SupplierModal({ editing, trades, onClose }: { editing: SupplierRow | "new" | null; trades: Record<string, string>; onClose: (msg?: string) => void }) {
  const t = useT();
  const s = editing && editing !== "new" ? editing : null;
  return (
    <Modal
      open={editing !== null}
      onClose={() => onClose()}
      size="lg"
      title={s ? t("Editar proveedor", "Edit supplier") : t("Añadir proveedor", "Add supplier")}
      description={t("Con su oficio y su zona, Urbalens lo sugiere en las incidencias que encajan.", "With their trade and area, Urbalens suggests them for matching issues.")}
    >
      {editing !== null && <SupplierForm key={s?.id ?? "new"} s={s} trades={trades} onDone={onClose} />}
    </Modal>
  );
}

function SupplierForm({ s, trades, onDone }: { s: SupplierRow | null; trades: Record<string, string>; onDone: (msg?: string) => void }) {
  const t = useT();
  const id = useId();
  const [state, action, busy] = useActionState<ActionState, FormData>(saveSupplierAction, {});
  const [tState, toggle, toggling] = useActionState<ActionState, FormData>(toggleSupplierAction, {});
  const [channel, setChannel] = useState<SupplierRow["preferred_channel"]>(s?.preferred_channel ?? "enlace");

  useEffect(() => { if (state.ok) onDone(state.message); }, [state, onDone]);
  useEffect(() => { if (tState.ok) onDone(tState.message); }, [tState, onDone]);

  const f = (k: string) => `${id}-${k}`;
  return (
    <>
      <form id={f("form")} action={action} className="stack sp-form">
        {s && <input type="hidden" name="id" value={s.id} />}
        <div className="sp-2">
          <div className="field">
            <label htmlFor={f("name")}>{t("Nombre", "Name")}</label>
            <input id={f("name")} name="name" className="input" required minLength={2} maxLength={160} defaultValue={s?.name ?? ""} autoComplete="off" placeholder={t("Jordi Puig", "Jordi Puig")} />
          </div>
          <div className="field">
            <label htmlFor={f("company")}>{t("Empresa", "Company")} <span className="muted">{t("(opcional)", "(optional)")}</span></label>
            <input id={f("company")} name="company" className="input" maxLength={160} defaultValue={s?.company ?? ""} autoComplete="off" />
          </div>
        </div>

        <fieldset className="field sp-trades">
          <legend>{t("Oficios", "Trades")}</legend>
          <div className="sp-checks">
            {Object.entries(trades).map(([k, label]) => (
              <label key={k} className="sp-check">
                <input type="checkbox" name="trades" value={k} defaultChecked={s?.trades.includes(k)} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="field">
          <label htmlFor={f("zones")}>{t("Zonas donde trabaja", "Areas they cover")} <span className="muted">{t("(separadas por comas)", "(comma separated)")}</span></label>
          <input id={f("zones")} name="zones" className="input" defaultValue={s?.zones.join(", ") ?? ""} placeholder={t("Gràcia, Eixample. Vacío = cualquiera", "Gràcia, Eixample. Empty = any")} autoComplete="off" />
        </div>

        <div className="sp-2">
          <div className="field">
            <label htmlFor={f("phone")}>{t("Móvil", "Mobile")}</label>
            <input id={f("phone")} name="phone" className="input" type="tel" inputMode="tel" defaultValue={s?.phone ? phone(s.phone) : ""} autoComplete="off" placeholder="612 345 678" />
          </div>
          <div className="field">
            <label htmlFor={f("email")}>{t("Correo", "Email")}</label>
            <input id={f("email")} name="email" className="input" type="email" defaultValue={s?.email ?? ""} autoComplete="off" />
          </div>
        </div>

        <fieldset className="field">
          <legend>{t("Cómo le avisamos", "How we notify them")}</legend>
          <div className="sp-seg">
            {(Object.keys(CHANNEL) as SupplierRow["preferred_channel"][]).map((c) => (
              <label key={c} className={channel === c ? "on" : ""}>
                <input type="radio" name="channel" value={c} checked={channel === c} onChange={() => setChannel(c)} />
                {t(...CHANNEL[c])}
              </label>
            ))}
          </div>
          <p className="muted t-13 sp-hint">
            {channel === "enlace" && t("Le enviamos un enlace privado con el trabajo. No necesita cuenta.", "We send a private link with the job. No account needed.")}
            {channel === "whatsapp" && t("Le escribimos por WhatsApp a su móvil.", "We message their mobile on WhatsApp.")}
            {channel === "email" && t("Le escribimos a su correo.", "We email them.")}
          </p>
        </fieldset>

        <div className="sp-2">
          <div className="field">
            <label htmlFor={f("fee")}>{t("Precio de salida", "Call-out fee")} <span className="muted">(€)</span></label>
            <input id={f("fee")} name="fee" className="input" inputMode="decimal" defaultValue={s?.callout_fee ?? ""} autoComplete="off" placeholder="35" />
          </div>
        </div>

        <div className="field">
          <label htmlFor={f("notes")}>{t("Notas internas", "Internal notes")} <span className="muted">{t("(el proveedor no las ve)", "(the supplier doesn't see them)")}</span></label>
          <textarea id={f("notes")} name="notes" className="input txt" rows={3} maxLength={1000} defaultValue={s?.notes ?? ""} />
        </div>

        {(state.error || tState.error) && <p className="error" role="alert">{state.error ?? tState.error}</p>}
      </form>

      <div className="md-foot sp-foot">
        {s && (
          <form action={toggle} className="sp-foot-left">
            <input type="hidden" name="id" value={s.id} />
            <input type="hidden" name="active" value={s.active ? "0" : "1"} />
            <button type="submit" className="btn ghost" disabled={toggling}>{s.active ? t("Pausar", "Pause") : t("Reactivar", "Reactivate")}</button>
          </form>
        )}
        <button type="button" className="btn ghost" onClick={() => onDone()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form={f("form")} className="btn acc" disabled={busy}>{busy ? t("Guardando…", "Saving…") : s ? t("Guardar cambios", "Save changes") : t("Añadir proveedor", "Add supplier")}</button>
      </div>
    </>
  );
}

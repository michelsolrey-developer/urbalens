"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { useLang, useT } from "@/i18n/client";
import { locale } from "@/i18n/core";
import { arrearsSettingsAction } from "@/app/panel/rentals-actions";
import type { ArrearsStats } from "@/lib/agency/arrears-core";
import { Modal } from "./Modal";
import { Msg } from "./Forms";

/** Resumen de impagos de los últimos 90 días y, para quien administra, los ajustes de la escalera. */
export function ArrearsSummary({ stats, days, auto, canAdmin }: { stats: ArrearsStats; days: number[]; auto: boolean; canAdmin: boolean }) {
  const t = useT();
  const loc = locale(useLang());
  const [open, setOpen] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const eur = (n: number) => `${n.toLocaleString(loc, { maximumFractionDigits: 0 })} €`;
  const empty = !stats.closed && !stats.open;
  const items: [string, string, string?][] = [
    [stats.within30 == null ? "—" : `${stats.within30} %`, t("Cobrado en 30 días o menos", "Collected within 30 days")],
    [eur(stats.recovered), t("Deuda recuperada", "Debt recovered"), t(`${stats.closed} impago${stats.closed === 1 ? "" : "s"} cerrado${stats.closed === 1 ? "" : "s"}`, `${stats.closed} closed`)],
    [stats.medianDays == null ? "—" : t(`${stats.medianDays} días`, `${stats.medianDays} days`), t("Mediana hasta cobrar", "Median days to collect")],
    [String(stats.open), t("Abiertos ahora", "Open now"), stats.open ? t(`${eur(stats.openDebt)} pendientes`, `${eur(stats.openDebt)} owed`) : undefined],
  ];
  return (
    <section className="imp-sum" aria-labelledby="imp-sum-h">
      <div className="imp-sum-h">
        <h2 id="imp-sum-h">{t("Impagos", "Unpaid rent")} <span><i aria-hidden="true">· </i>{t("últimos 90 días", "last 90 days")}</span></h2>
        {canAdmin && <button type="button" className="btn ghost" onClick={() => setOpen(true)}>{t("Ajustar escalera", "Adjust the ladder")}</button>}
      </div>
      {empty ? <p className="muted t-14" style={{ margin: 0 }}>{t("Ningún impago en los últimos 90 días. Si una renta se retrasa, los recordatorios empiezan solos.", "No unpaid rent in the last 90 days. If rent is late, reminders start on their own.")}</p>
        : <ul className="imp-sum-l">{items.map(([v, l, s]) => <li key={l}><b>{v}</b><span>{l}</span>{s && <small>{s}</small>}</li>)}</ul>}
      <p className="imp-sum-f">
        {t(`Recordatorios al inquilino los días ${days[0]}, ${days[1]} y ${days[2]} después del vencimiento; aviso al propietario y al avalista el día ${days[3]}, siempre con tu aprobación.`, `Tenant reminders on days ${days[0]}, ${days[1]} and ${days[2]} after the due date; owner and guarantor notice on day ${days[3]}, always with your approval.`)}{" "}
        {auto ? t("Los recordatorios salen solos.", "Reminders are sent automatically.") : t("Cada recordatorio espera tu aprobación.", "Each reminder waits for your approval.")}
      </p>
      {flash && <p className="ok-msg" role="status" style={{ margin: "8px 0 0" }}>{flash}</p>}
      {open && <SettingsModal days={days} auto={auto} onClose={(m) => { setOpen(false); if (m) setFlash(m); }} />}
    </section>
  );
}

function SettingsModal({ days, auto, onClose }: { days: number[]; auto: boolean; onClose: (m?: string) => void }) {
  const t = useT();
  const [s, action] = useActionState(arrearsSettingsAction, {});
  const seen = useRef<typeof s | null>(null);
  useEffect(() => { if (s.ok && seen.current !== s) { seen.current = s; onClose(s.message); } }, [s, onClose]);
  const labels = [t("1.er recordatorio", "1st reminder"), t("2.º recordatorio", "2nd reminder"), t("3.er recordatorio", "3rd reminder"), t("Aviso al propietario", "Owner notice")];
  return (
    <Modal open onClose={() => onClose()} title={t("Ajustar la escalera de impagos", "Adjust the unpaid-rent ladder")}
      description={t("Cuántos días después del vencimiento sale cada paso. Vale para todos los alquileres de la agencia desde mañana.", "How many days after the due date each step goes out. Applies to every rental from tomorrow.")}
      footer={<>
        <button type="button" className="btn ghost" onClick={() => onClose()}>{t("Cancelar", "Cancel")}</button>
        <button type="submit" form="imp-set-f" className="btn acc">{t("Guardar", "Save")}</button>
      </>}>
      <form id="imp-set-f" action={action} className="stack" style={{ gap: 14 }}>
        <div className="imp-days">
          {labels.map((l, i) => (
            <label key={l} className="field">{l}
              <span className="imp-day-in"><input className="input" type="number" name={`d${i + 1}`} min={1} max={120} step={1} defaultValue={days[i]} required inputMode="numeric" /><span>{t("días", "days")}</span></span>
            </label>
          ))}
        </div>
        <label className="imp-auto"><input type="checkbox" name="auto" defaultChecked={auto} />{t("Los recordatorios al inquilino salen solos (si no, cada uno espera tu aprobación)", "Tenant reminders go out on their own (otherwise each waits for approval)")}</label>
        <p className="muted t-13" style={{ margin: 0 }}>{t("El aviso al propietario y al avalista siempre espera a que lo apruebe una persona.", "The owner and guarantor notice always waits for a person's approval.")}</p>
        <Msg s={s} />
      </form>
    </Modal>
  );
}

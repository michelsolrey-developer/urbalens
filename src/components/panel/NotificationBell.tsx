"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "@/i18n/Link";
import { useLang, useLRouter, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { NOTIF_KINDS, type NotifKind } from "@/lib/agency/notify-core";
import type { Notification } from "@/lib/agency/notify";
import { IcBell } from "./Icons";

/** «hace 5 min», «ayer»… en el idioma de la interfaz. */
export function timeAgo(iso: string, en: boolean) {
  const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (m < 1) return en ? "just now" : "ahora";
  if (m < 60) return en ? `${m} min ago` : `hace ${m} min`;
  if (m < 1440) return en ? `${Math.round(m / 60)} h ago` : `hace ${Math.round(m / 60)} h`;
  if (m < 2880) return en ? "yesterday" : "ayer";
  return new Date(iso).toLocaleDateString(en ? "en-GB" : "es-ES", { day: "numeric", month: "short" });
}

export const kindLabel = (k: string, en: boolean) => {
  const x = NOTIF_KINDS[k as NotifKind];
  return x ? (en ? x.en : x.es) : en ? "Test" : "Prueba";
};

/** Un aviso de la lista (campana y página de avisos). */
export function NotificationItem({ n, onOpen }: { n: Notification; onOpen: (n: Notification) => void }) {
  const lang = useLang();
  const en = lang === "en";
  return (
    <button type="button" className={`nb-item${n.read_at ? "" : " unread"}`} onClick={() => onOpen(n)}>
      <span className={`nb-dot ${n.level}`} aria-hidden="true" />
      <span className="nb-text">
        <span className="nb-meta">{kindLabel(n.kind, en)} · {timeAgo(n.created_at, en)}{!n.read_at && <span className="sr-only">{en ? " · unread" : " · sin leer"}</span>}</span>
        <b>{tr(n.title, lang)}</b>
        <span className="nb-body">{tr(n.body, lang)}</span>
      </span>
    </button>
  );
}

/** Campana de la barra superior: avisos sin leer y los últimos, con acceso a todos y a sus ajustes. */
export function NotificationBell({ initial }: { initial: number }) {
  const t = useT();
  const router = useLRouter();
  const path = usePathname();
  const [unread, setUnread] = useState(initial);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notification[] | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/panel/avisos", { cache: "no-store" });
      if (!r.ok) return;
      const j = (await r.json()) as { items: Notification[]; unread: number };
      setItems(j.items); setUnread(j.unread);
    } catch { /* sin conexión: se queda como estaba */ }
  }, []);

  // Al cambiar de página se actualiza el contador (el armazón del panel no se vuelve a pintar).
  useEffect(() => { const id = setTimeout(load, 400); return () => clearTimeout(id); }, [path, load]);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);

  const post = (body: object) => fetch("/api/panel/avisos", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }).then((r) => r.json()).then((j) => { if (typeof j.unread === "number") setUnread(j.unread); }).catch(() => {});

  const openItem = (n: Notification) => {
    if (!n.read_at) { setItems((xs) => xs?.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)) ?? null); void post({ ids: [n.id] }); }
    setOpen(false);
    router.push(n.href ?? "/panel/avisos");
  };
  const readAll = () => { setItems((xs) => xs?.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })) ?? null); setUnread(0); void post({ all: true }); };

  return (
    <div className="nb" ref={box}>
      <button type="button" className="app-icbtn" aria-haspopup="dialog" aria-expanded={open} onClick={() => { setOpen((o) => !o); if (!open) void load(); }}
        aria-label={unread ? t(`Avisos: ${unread} sin leer`, `Alerts: ${unread} unread`) : t("Avisos", "Alerts")} title={t("Avisos", "Alerts")}>
        <IcBell size={18} />{unread > 0 && <i>{unread > 99 ? "99+" : unread}</i>}
      </button>
      {open && (
        <div className="nb-pop" role="dialog" aria-label={t("Avisos", "Alerts")}>
          <div className="nb-head">
            <b>{t("Avisos", "Alerts")}</b>
            {unread > 0 && <button type="button" className="as-link t-13" onClick={readAll}>{t("Marcar todo como leído", "Mark all as read")}</button>}
          </div>
          <div className="nb-list">
            {items === null ? <p className="muted t-13 nb-empty">{t("Cargando…", "Loading…")}</p>
              : items.length ? items.map((n) => <NotificationItem key={n.id} n={n} onOpen={openItem} />)
              : <p className="muted t-13 nb-empty">{t("No tienes avisos. Aquí te avisaremos de caducidades, alertas bloqueantes, documentos rechazados y lo que prepare la IA.", "No alerts. We'll let you know here about expiry dates, blocking alerts, rejected documents and what the AI prepares.")}</p>}
          </div>
          <div className="nb-foot">
            <Link href="/panel/avisos" onClick={() => setOpen(false)}>{t("Ver todos", "See all")}</Link>
            <Link href="/panel/ajustes/avisos" onClick={() => setOpen(false)}>{t("Ajustes de avisos", "Alert settings")}</Link>
          </div>
        </div>
      )}
    </div>
  );
}

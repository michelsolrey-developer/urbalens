"use client";
import Link from "@/i18n/Link";
import { useSearchParams } from "next/navigation";
import { useLRouter as useRouter, useLang, usePath, useT } from "@/i18n/client";
import { tr } from "@/i18n/dict";
import { useEffect, useId, useRef, useState } from "react";
import { IcContacts, IcFunnel, IcHome, IcSearch } from "./Icons";

type Res = {
  assets: { total: number; items: { id: string; title: string | null; address: string | null; zone: string | null; contacts: string[] }[] };
  contacts: { total: number; items: { id: string; full_name: string; email: string | null; phone: string | null; context: string | null }[] };
  leads: { total: number; items: { id: string; kind: string; status: string; contact: { id: string; name: string } | null; zone: string | null; needs: string | null; asset: string | null }[] };
};
type Item = { href: string; title: string; sub: string; group: "Inmuebles" | "Contactos" | "Oportunidades" };
const KIND: Record<string, [string, string]> = { comprador: ["Comprar", "Buy"], inquilino: ["Alquilar", "Rent"], propietario: ["Captación", "Acquisition"] };
const GROUP_EN: Record<string, string> = { Inmuebles: "Properties", Contactos: "Contacts", Oportunidades: "Opportunities" };
const STAGE: Record<string, string> = { nuevo: "Nuevo", contactado: "Contactado", visita: "Visita", oferta: "Oferta", ganado: "Ganado", perdido: "Perdido" };

/** Buscador de la barra superior: busca en inmuebles, contactos y oportunidades mientras escribes. */
export function GlobalSearch() {
  const router = useRouter();
  const t = useT();
  const lang = useLang();
  const path = usePath();
  const sp = useSearchParams();
  const [q, setQ] = useState(path === "/panel/buscar" ? sp.get("q") ?? "" : "");
  const [res, setRes] = useState<Res | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const box = useRef<HTMLFormElement>(null);
  const listId = useId();

  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setRes(null); return; }
    const ctrl = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const r = await fetch(`/api/panel/buscar?q=${encodeURIComponent(t)}`, { signal: ctrl.signal });
        if (r.ok) { setRes(await r.json()); setActive(-1); }
      } catch { /* cancelada */ } finally { setLoading(false); }
    }, 180);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [q]);
  useEffect(() => {
    const close = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const items: Item[] = res ? [
    ...res.assets.items.map((a) => ({ group: "Inmuebles" as const, href: `/panel/inmuebles/${a.id}`, title: a.title || a.address || t("Inmueble", "Property"), sub: [a.title ? a.address : null, a.zone, a.contacts[0]].filter(Boolean).join(" · ") })),
    ...res.contacts.items.map((c) => ({ group: "Contactos" as const, href: `/panel/contactos/${c.id}`, title: c.full_name, sub: [c.phone, c.email, c.context].filter(Boolean).join(" · ") })),
    ...res.leads.items.map((l) => ({ group: "Oportunidades" as const, href: `/panel/leads?q=${encodeURIComponent(l.contact?.name ?? q)}`, title: `${l.contact?.name ?? t("Oportunidad", "Opportunity")} · ${KIND[l.kind] ? t(...KIND[l.kind]) : l.kind}`, sub: [tr(STAGE[l.status], lang), l.zone, l.asset, l.needs].filter(Boolean).join(" · ") })),
  ] : [];
  const total = res ? res.assets.total + res.contacts.total + res.leads.total : 0;
  const all = `/panel/buscar?q=${encodeURIComponent(q.trim())}`;

  function onKey(e: React.KeyboardEvent) {
    if (!open || !items.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); setActive((i) => (i + 1) % items.length); }
    else if (e.key === "ArrowUp") { e.preventDefault(); setActive((i) => (i <= 0 ? items.length - 1 : i - 1)); }
    else if (e.key === "Escape") setOpen(false);
  }
  const Ic = { Inmuebles: IcHome, Contactos: IcContacts, Oportunidades: IcFunnel };

  return (
    <form ref={box} className="app-search gs" role="search" onSubmit={(e) => { e.preventDefault(); if (active >= 0 && items[active]) router.push(items[active].href); else if (q.trim()) router.push(all); setOpen(false); }}>
      <input name="q" value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} onKeyDown={onKey} autoComplete="off"
        placeholder={t("Buscar inmuebles, direcciones, zonas, contactos…", "Search properties, addresses, areas, contacts…")} aria-label={t("Buscar en el panel", "Search the dashboard")} role="combobox" aria-expanded={open && q.trim().length >= 2} aria-controls={listId} aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined} />
      <button type="submit" aria-label={t("Buscar", "Search")}><IcSearch size={18} /></button>
      {open && q.trim().length >= 2 && (
        <div className="gs-pop" id={listId} role="listbox">
          {!res && loading && <p className="gs-empty">{t("Buscando…", "Searching…")}</p>}
          {res && !items.length && <p className="gs-empty">{t(`Nada coincide con «${q.trim()}». Prueba con otra palabra: calle, barrio, nombre o teléfono.`, `Nothing matches «${q.trim()}». Try another word: street, area, name or phone.`)}</p>}
          {(["Inmuebles", "Contactos", "Oportunidades"] as const).map((g) => {
            const gi = items.map((x, i) => [x, i] as const).filter(([x]) => x.group === g);
            if (!gi.length) return null;
            const I = Ic[g];
            return (
              <div key={g} className="gs-group">
                <div className="gs-h">{lang === "en" ? GROUP_EN[g] : g}</div>
                {gi.map(([x, i]) => (
                  <Link key={x.href + i} id={`${listId}-${i}`} role="option" aria-selected={active === i} href={x.href} className={active === i ? "on" : undefined} onMouseEnter={() => setActive(i)} onClick={() => setOpen(false)}>
                    <span className="gs-ic"><I size={16} /></span><span className="gs-t"><b>{x.title}</b>{x.sub && <span>{x.sub}</span>}</span>
                  </Link>
                ))}
              </div>
            );
          })}
          {items.length > 0 && <Link className="gs-all" href={all} onClick={() => setOpen(false)}>{t("Ver todos los resultados", "See all results")} ({total}) →</Link>}
        </div>
      )}
    </form>
  );
}

"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { useLang, useT } from "@/i18n/client";
import { EmptyState } from "@/components/panel/States";
import { IcInbox } from "@/components/panel/Icons";

export type CaseRow = {
  id: string; ref: string; subject: string; lastAt: string; address: string | null;
  people: { name: string; role: string }[];
  last: { body: string; direction: string; who: string | null } | null;
  state: { bucket: "te_necesita" | "esperando" | "en_marcha" | "cerrado"; label: string; tone: string };
};
type View = "todos" | "te_necesita" | "esperando" | "en_marcha" | "cerrados";

const ROLE_ES: Record<string, string> = { inquilino: "inquilino", propietario: "propietario", residente: "residente", proveedor: "proveedor", otro: "contacto" };
const ROLE_EN: Record<string, string> = { inquilino: "tenant", propietario: "owner", residente: "resident", proveedor: "supplier", otro: "contact" };

/** «5 min», «2 h», «ayer», «12 dic». Sin segundos: la bandeja no es un reloj. */
export function when(iso: string, now = Date.now(), en = false) {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 1) return en ? "now" : "ahora";
  if (m < 60) return `${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h`;
  if (h < 48) return en ? "yesterday" : "ayer";
  return new Date(iso).toLocaleDateString(en ? "en-GB" : "es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" }).replace(".", "");
}

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function CaseBoard({ rows, closed }: { rows: CaseRow[]; closed: CaseRow[] }) {
  const t = useT();
  const en = useLang() === "en";
  const [view, setView] = useState<View>(rows.some((r) => r.state.bucket === "te_necesita") ? "te_necesita" : "todos");
  const [q, setQ] = useState("");
  const panel = useId();

  const count = (b: CaseRow["state"]["bucket"]) => rows.filter((r) => r.state.bucket === b).length;
  const tabs: [View, string, number][] = [
    ["todos", t("Todos", "All"), rows.length],
    ["te_necesita", t("Te necesita", "Needs you"), count("te_necesita")],
    ["esperando", t("Esperando", "Waiting"), count("esperando")],
    ["en_marcha", t("En marcha", "In progress"), count("en_marcha")],
    ["cerrados", t("Cerrados", "Closed"), closed.length],
  ];

  const shown = useMemo(() => {
    const base = view === "cerrados" ? closed : view === "todos" ? rows : rows.filter((r) => r.state.bucket === view);
    const n = norm(q.trim());
    if (!n) return base;
    return base.filter((r) => norm([r.ref, r.subject, r.address ?? "", ...r.people.map((p) => p.name)].join(" ")).includes(n));
  }, [view, q, rows, closed]);

  const groups: [string, CaseRow[]][] = view === "todos"
    ? ([["te_necesita", t("Te necesita", "Needs you")], ["esperando", t("Esperando", "Waiting")], ["en_marcha", t("En marcha", "In progress")]] as const)
        .map(([b, title]) => [title, shown.filter((r) => r.state.bucket === b)] as [string, CaseRow[]]).filter(([, l]) => l.length)
    : [["", shown]];

  if (!rows.length && !closed.length) {
    return (
      <EmptyState icon={<IcInbox size={24} />} title={t("Aún no hay casos", "No cases yet")}
        text={t("Cuando un inquilino, un propietario o un proveedor escriba, el Gestor IA abrirá un caso aquí. Solo verás arriba lo que necesita a una persona.", "When a tenant, owner or supplier writes, the AI manager opens a case here. Only what needs a person goes to the top.")}
        actions={[[t("Ver proveedores", "See suppliers"), "/panel/proveedores"]]} />
    );
  }

  return (
    <div className="bj">
      <div className="bj-bar">
        <div className="bj-tabs" role="tablist" aria-label={t("Filtrar casos", "Filter cases")}>
          {tabs.map(([k, label, n]) => (
            <button key={k} type="button" role="tab" id={`${panel}-${k}`} aria-selected={view === k} aria-controls={panel} onClick={() => setView(k)}>
              {label} <span className={k === "te_necesita" && n ? "bj-n bj-n-no" : "bj-n"}>{n}</span>
            </button>
          ))}
        </div>
        <label className="bj-search">
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <span className="sr-only">{t("Buscar", "Search")}</span>
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("Buscar caso, piso o persona", "Search case, flat or person")} />
        </label>
      </div>

      <div id={panel} role="tabpanel" aria-labelledby={`${panel}-${view}`}>
        {shown.length === 0 ? (
          <p className="bj-none">
            {q ? t(`Ningún caso coincide con «${q}».`, `No case matches “${q}”.`)
              : view === "te_necesita" ? t("Nada te espera: el Gestor IA lo tiene todo encaminado.", "Nothing is waiting for you: the AI manager has it all in hand.")
              : t("No hay casos aquí.", "No cases here.")}
          </p>
        ) : groups.map(([title, list]) => (
          <section key={title || "all"} className="bj-group" aria-label={title || undefined}>
            {title && <h2 className="bj-h">{title} <span>{list.length}</span></h2>}
            <ul className="bj-list card">
              {list.map((r) => (
                <li key={r.id}>
                  <Link href={`/panel/bandeja/${r.id}`} className="bj-row">
                    <span className={`bj-dot ${r.state.tone}`} aria-hidden="true" />
                    <span className="bj-main">
                      <span className="bj-title"><b>{r.subject}</b>{r.address && <span className="bj-addr"> · {r.address}</span>}</span>
                      {r.last && <span className="bj-last">{r.last.direction === "saliente" ? t("Gestor IA: ", "AI manager: ") : r.last.who ? `${r.last.who.split(" ")[0]}: ` : ""}{r.last.body}</span>}
                    </span>
                    <span className="bj-people" aria-label={r.people.map((p) => `${p.name} (${(en ? ROLE_EN : ROLE_ES)[p.role] ?? p.role})`).join(", ")}>
                      {r.people.slice(0, 3).map((p, i) => <span key={i} className={`bj-av r-${p.role}`} title={`${p.name} · ${(en ? ROLE_EN : ROLE_ES)[p.role] ?? p.role}`}>{p.name.trim()[0]?.toUpperCase()}</span>)}
                      {r.people.length > 3 && <span className="bj-av">+{r.people.length - 3}</span>}
                    </span>
                    <span className={`bj-state ${r.state.tone}`}>{r.state.label}</span>
                    <time className="bj-when" dateTime={r.lastAt} suppressHydrationWarning>{when(r.lastAt, Date.now(), en)}</time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}

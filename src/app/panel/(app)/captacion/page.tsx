import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { PanelShell } from "@/components/panel/PanelShell";
import { requireMembership } from "@/lib/agency/service";
import { captacionPipeline, type PipelineCard } from "@/lib/agency/captacion";
import { RESPONSE_LABEL } from "@/lib/agency/captacion-core";
import { getAgent } from "@/lib/agency/agents";
import { AddOwnerForm } from "@/components/panel/CaptacionForms";
import { captStageAction } from "@/app/panel/captacion-actions";
import { can } from "@/lib/agency/roles-core";
import { getLang } from "@/i18n/server";
import { locale, makeT, type T } from "@/i18n/core";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Acquisition" : "Captación", robots: { index: false } };
}

const COLS: [string, [string, string], [string, string]][] = [
  ["nuevo", ["Nuevo", "New"], ["Aún sin hablar", "Not contacted yet"]],
  ["contactado", ["Contactado", "Contacted"], ["Hay que ir a verlo", "Visit needed"]],
  ["visita", ["Valoración hecha", "Valuation done"], ["Falta la propuesta", "Proposal pending"]],
  ["oferta", ["Propuesta enviada", "Proposal sent"], ["Esperando respuesta", "Awaiting reply"]],
  ["ganado", ["Encargo firmado", "Mandate signed"], ["En cartera", "In portfolio"]],
];
const OP: Record<string, [string, string]> = { venta: ["Venta", "Sale"], alquiler: ["Alquiler", "Rental"], alquiler_temporada: ["Temporada", "Seasonal"] };
const NEXT: Record<string, string> = { nuevo: "contactado", contactado: "visita", visita: "oferta", oferta: "ganado" };

function proposalChip(c: PipelineCard, t: T, loc: string) {
  const p = c.proposal;
  if (!p) return null;
  if (p.response) return <span className={`chip ${p.response.kind === "ahora_no" ? "" : "ok"}`}>{t(RESPONSE_LABEL[p.response.kind], p.response.kind === "llamar" ? "Wants a call" : p.response.kind === "encargar" ? "Wants to sign" : "Not now")}</span>;
  if (p.expired) return <span className="chip">{t("Propuesta caducada", "Proposal expired")}</span>;
  if (!p.views) return <span className="chip warn">{t("No la ha abierto", "Not opened")}</span>;
  return <span className="chip">{t(`Vista ${p.views} ${p.views === 1 ? "vez" : "veces"}`, `Viewed ${p.views}×`)}{p.viewedAt ? ` · ${new Date(p.viewedAt).toLocaleDateString(loc, { day: "numeric", month: "short" })}` : ""}</span>;
}

export default async function CaptacionPage({ searchParams }: { searchParams: Promise<{ nuevo?: string }> }) {
  const m = await requireMembership("/panel/captacion");
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const loc = locale(lang);
  const [cards, agent] = await Promise.all([captacionPipeline(m.agency.id), getAgent(m.agency.id, "captacion")]);
  const open = cards.filter((c) => c.status !== "perdido" && c.status !== "ganado");
  const lost = cards.filter((c) => c.status === "perdido");
  const won = cards.filter((c) => c.status === "ganado");
  const sent = cards.filter((c) => c.proposal);
  const replies = cards.filter((c) => c.proposal?.response && c.proposal.response.kind !== "ahora_no" && c.status !== "ganado");
  const closed = won.length + lost.length;
  const write = can(m.role, "escribir");
  const approve = can(m.role, "aprobar");
  const stats: [string, string, string?][] = [
    [String(open.length), t("En captación", "In progress")],
    [String(sent.length), t("Propuestas enviadas", "Proposals sent"), sent.length ? (() => { const n = sent.filter((c) => c.proposal!.views > 0).length; return t(`${n} abierta${n === 1 ? "" : "s"}`, `${n} opened`); })() : undefined],
    [String(replies.length), t("Piden que les llames", "Want a call"), replies.length ? t("Llama hoy", "Call today") : undefined],
    [closed ? `${Math.round((won.length / closed) * 100)} %` : "—", t("Encargos conseguidos", "Mandates won"), closed ? t(`${won.length} de ${closed} cerradas`, `${won.length} of ${closed} closed`) : undefined],
  ];
  return (
    <PanelShell m={m} current="/panel/captacion" title={t("Captación", "Acquisition")}
      sub={t("Propietarios a los que quieres representar: de la primera llamada al encargo firmado, con una propuesta basada en datos oficiales.", "Owners you want to represent: from first call to signed mandate, with a proposal built on official data.")}
      actions={write ? <Link className="btn acc" href="/panel/captacion?nuevo=1#alta">{t("Nuevo propietario", "New owner")}</Link> : undefined}>
      <div className="stack" style={{ gap: 20 }}>
        <ul className="cap-stats">{stats.map(([v, l, s]) => <li key={l}><b>{v}</b><span>{l}</span>{s && <small>{s}</small>}</li>)}</ul>

        {!agent.enabled && <p className="ag-note" style={{ margin: 0 }}>{t("El agente de captación está sin activar. Activado, cada mañana prepara el seguimiento de las propuestas sin respuesta, retoma a los propietarios parados y avisa de los contratos de alquiler que terminan. Lo envía siempre una persona.", "The acquisition agent is off. When on, every morning it drafts follow-ups for unanswered proposals, picks up stalled owners and flags rental contracts that are ending. A person always sends.")} <Link href="/panel/agentes/captacion">{t("Configurarlo", "Set it up")}</Link></p>}

        {(sp.nuevo || !cards.length) && write && (
          <section className="card" id="alta" style={{ padding: 20 }}>
            <h2 className="h3" style={{ marginTop: 0 }}>{t("Nuevo propietario", "New owner")}</h2>
            <AddOwnerForm />
          </section>
        )}

        <div className="cap-board">
          {COLS.map(([key, title, hint]) => {
            const list = cards.filter((c) => c.status === key);
            return (
              <section key={key} className="cap-col" aria-label={t(...title)}>
                <header><b>{t(...title)}</b><span className="muted t-13">{list.length}</span></header>
                {!list.length && <p className="muted t-13 cap-empty">{t(...hint)}</p>}
                <ul>{list.map((c) => (
                  <li key={c.leadId} className={`cap-card${c.proposal?.response && c.proposal.response.kind !== "ahora_no" && key !== "ganado" ? " hot" : ""}`}>
                    <b>{c.name}</b>
                    {c.asset ? <Link className="t-13" href={`/panel/inmuebles/${c.asset.id}?vista=propuesta`}>{c.asset.where}</Link> : <span className="muted t-13">{t("Sin inmueble", "No property")}</span>}
                    <span className="muted t-13">{[c.asset?.operation ? t(...(OP[c.asset.operation] ?? ["", ""])) : null, c.phone, new Date(c.updatedAt).toLocaleDateString(loc, { day: "numeric", month: "short" })].filter(Boolean).join(" · ")}</span>
                    {proposalChip(c, t, loc)}
                    {c.proposal?.response?.phone && <a className="t-13" href={`tel:${c.proposal.response.phone.replace(/\s/g, "")}`}>{t("Llamar al", "Call")} {c.proposal.response.phone}</a>}
                    {NEXT[key] && (NEXT[key] === "ganado" ? approve : write) && (
                      <form action={captStageAction} className="cap-move">
                        <input type="hidden" name="lead_id" value={c.leadId} />
                        <button className="btn ghost sm" type="submit" name="status" value={NEXT[key]}>{NEXT[key] === "ganado" ? t("Encargo firmado", "Mandate signed") : `→ ${t(...COLS.find((x) => x[0] === NEXT[key])![1])}`}</button>
                        {write && <button className="btn ghost sm" type="submit" name="status" value="perdido" aria-label={t(`Descartar a ${c.name}`, `Drop ${c.name}`)}>{t("Descartar", "Drop")}</button>}
                      </form>
                    )}
                  </li>
                ))}</ul>
              </section>
            );
          })}
        </div>
        {!!lost.length && (
          <details className="cap-lost">
            <summary>{t(`Descartados (${lost.length})`, `Dropped (${lost.length})`)}</summary>
            <ul>{lost.map((c) => <li key={c.leadId}>{c.name}{c.asset ? ` · ${c.asset.where}` : ""}{c.proposal?.response?.comment ? ` · «${c.proposal.response.comment}»` : ""}</li>)}</ul>
          </details>
        )}
      </div>
    </PanelShell>
  );
}

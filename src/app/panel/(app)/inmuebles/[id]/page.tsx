import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, getAssetForMember, requireMembership } from "@/lib/agency/service";
import { checklist, DOC_LABEL, type Alert, type AgencyDoc, type DocKind, type Operation } from "@/lib/agency/alerts";
import type { ReportSummary } from "@/lib/report/types";
import { PanelShell } from "@/components/panel/PanelShell";
import { ProcessQueue } from "@/components/panel/ProcessQueue";
import { DocumentForm, ShareForm } from "@/components/panel/Forms";
import { CopyField } from "@/components/panel/CopyField";
import { deleteAssetAction, deleteDocumentAction, retryAssetAction, revokeShareAction } from "@/app/panel/actions";
import { eur } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Expediente", robots: { index: false } };

const UUID = /^[0-9a-f-]{36}$/i;
const OP: Record<string, string> = { venta: "Venta", alquiler: "Alquiler", alquiler_temporada: "Alquiler de temporada" };
const ST: Record<string, [string, string]> = { falta: ["no", "Falta"], caducado: ["no", "Caducado"], caduca: ["warn", "Caduca pronto"], vigente: ["ok", "Vigente"] };

export default async function AssetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ generar?: string; doc?: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const m = await requireMembership(`/panel/inmuebles/${id}`);
  const sp = await searchParams;
  const a = await getAssetForMember(m, id);
  if (!a) notFound();
  const db = createAdminClient();
  const [{ data: docs }, { data: shares }, report] = await Promise.all([
    db.from("agency_documents").select("id, kind, issued_at, expires_at, summary, checks, extracted, created_at").eq("asset_id", id).order("created_at", { ascending: false }),
    db.from("agency_shares").select("id, token, agent_name, views, revoked_at, created_at").eq("asset_id", id).order("created_at", { ascending: false }),
    a.report_id ? db.from("reports").select("id, summary, properties(ref_catastral, address, year_built, built_m2)").eq("id", a.report_id).single().then((r) => r.data) : Promise.resolve(null),
  ]);
  const alerts = (a.alerts ?? []) as Alert[];
  const list = checklist(a.operation as Operation, (docs ?? []) as AgencyDoc[]);
  const sum = report?.summary as ReportSummary | undefined;
  const prop = (Array.isArray(report?.properties) ? report?.properties[0] : report?.properties) as { ref_catastral: string; address: string; year_built: number | null; built_m2: number | null } | undefined;
  const pending = a.report_status === "pendiente" || a.report_status === "generando";
  const h = await headers();
  const site = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;

  return (
    <PanelShell m={m} current="">
      <p style={{ margin: "0 0 8px" }}><Link href="/panel/inmuebles">← Cartera</Link></p>
      <div className="rep-head" style={{ paddingTop: 0 }}>
        <div>
          <div className="eyebrow">{OP[a.operation ?? "venta"]}{a.external_ref ? ` · Ref. ${a.external_ref}` : ""}</div>
          <h1 style={{ fontFamily: "var(--f-display)", fontSize: "clamp(28px,4vw,42px)", margin: "6px 0" }}>{a.title || prop?.address || a.address || a.ref_catastral}</h1>
          <div className="muted">{[prop?.address && a.title ? prop.address : null, a.floor && `Planta ${a.floor}`, a.door && `Puerta ${a.door}`, prop?.ref_catastral && `Ref. catastral ${prop.ref_catastral}`].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="facts">
          <div><b className="num">{a.price ? eur(Number(a.price)) : "—"}</b><span>{a.operation === "venta" ? "Precio" : "Renta mensual"}</span></div>
          <div><b className="num">{a.m2 ? `${a.m2} m²` : "—"}</b><span>Anunciados</span></div>
          <div><b className="num">{prop?.built_m2 ? `${prop.built_m2} m²` : "—"}</b><span>Catastro</span></div>
          <div><b className="num">{prop?.year_built ?? "—"}</b><span>Construcción</span></div>
        </div>
      </div>

      {pending && <ProcessQueue pending={1} auto={sp.generar === "1" || a.report_status === "pendiente"} />}
      {a.report_status === "error" && (
        <div className="card" style={{ padding: 14, marginBottom: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span className="dot red" /><span>{a.report_error ?? "No se pudo generar el informe."}</span>
          <form action={retryAssetAction}><input type="hidden" name="id" value={a.id} /><button className="btn ghost" type="submit">Reintentar</button></form>
        </div>
      )}

      <div className="two">
        <div className="stack">
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: "0 0 10px" }}>Alertas</h2>
            {alerts.length ? <ul className="issues">{alerts.map((x) => <li key={x.code}><span className={`dot ${x.level}`} /><span>{x.text}{x.doc && <> · <Link href={`?doc=${x.doc}#documento`}>Añadir</Link></>}</span></li>)}</ul>
              : <p className="muted" style={{ margin: 0 }}>{a.report_id ? "Sin alertas: el expediente está completo y vigente." : "Las alertas aparecerán cuando el informe esté listo."}</p>}
          </section>

          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: "0 0 10px" }}>Expediente</h2>
            <ul className="doclist">{list.map((d) => {
              const [cls, label] = ST[d.status];
              return (
                <li key={d.kind}>
                  <div><b>{d.label}</b>{d.required && <span className="muted"> · requerido</span>}<div className="muted" style={{ fontSize: 13 }}>{d.expires ? `Caduca el ${d.expires}` : d.why ?? ""}</div></div>
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>{(d.status !== "falta" || d.required) && <span className={`chip ${cls}`}><i />{label}</span>}<Link href={`?doc=${d.kind}#documento`} style={{ fontSize: 13 }}>{d.status === "falta" ? "Añadir" : "Actualizar"}</Link></span>
                </li>
              );
            })}</ul>
          </section>

          <DocumentForm assetId={a.id} initialKind={sp.doc} key={sp.doc ?? "doc"} />

          {!!docs?.length && (
            <section className="card" style={{ padding: 18 }}>
              <h2 style={{ fontFamily: "var(--f-display)", margin: "0 0 10px" }}>Documentos leídos</h2>
              <ul className="doclist">{docs.map((d) => (
                <li key={d.id}>
                  <div style={{ flex: 1 }}>
                    <b>{DOC_LABEL[d.kind as DocKind]}</b> <span className="muted" style={{ fontSize: 13 }}>· {new Date(d.created_at).toLocaleDateString("es-ES")}{d.issued_at ? ` · emitido ${d.issued_at}` : ""}{d.expires_at ? ` · caduca ${d.expires_at}` : ""}</span>
                    {d.summary && <p style={{ margin: "4px 0 0", fontSize: 13.5 }}>{d.summary}</p>}
                    {((d.checks ?? []) as { level: string; text: string }[]).map((c, i) => <div key={i} style={{ fontSize: 13 }}><span className={`dot ${c.level}`} style={{ marginRight: 6 }} />{c.text}</div>)}
                  </div>
                  <form action={deleteDocumentAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="asset_id" value={a.id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>Quitar</button></form>
                </li>
              ))}</ul>
            </section>
          )}
        </div>

        <div className="stack">
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: "0 0 10px" }}>Informe del inmueble</h2>
            {sum ? (
              <>
                <div className="lights" style={{ marginBottom: 10 }}>
                  <div className="light r"><b className="num">{sum.red}</b><span>Rojas</span></div>
                  <div className="light a"><b className="num">{sum.amber}</b><span>Ámbar</span></div>
                  <div className="light g"><b className="num">{sum.green}</b><span>Verdes</span></div>
                </div>
                <ul className="issues" style={{ fontSize: 13.5 }}>{sum.issues.slice(0, 4).map((i, k) => <li key={k}><span className={`dot ${i.level}`} /><span>{i.text}</span></li>)}</ul>
                <p style={{ margin: "10px 0 0" }}><Link href={`/informe/${report!.id}`} target="_blank">Ver informe completo</Link></p>
              </>
            ) : <p className="muted" style={{ margin: 0 }}>{pending ? "Generando…" : "Sin informe todavía."}</p>}
            {a.operation !== "venta" && <p style={{ margin: "10px 0 0", fontSize: 13.5 }}><Link href="/alquiler">Comprobar la renta con el índice de referencia</Link></p>}
          </section>

          {a.report_id && (
            <section className="stack">
              <h2 style={{ fontFamily: "var(--f-display)", margin: "8px 0 0" }}>Compartir con tu marca</h2>
              <ShareForm assetId={a.id} defaultAgent={m.email ?? ""} />
              {!!shares?.length && (
                <ul className="doclist">{shares.map((s) => (
                  <li key={s.id}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="muted" style={{ fontSize: 13 }}>{new Date(s.created_at).toLocaleDateString("es-ES")} · {s.views} visita(s){s.agent_name ? ` · ${s.agent_name}` : ""}{s.revoked_at ? " · desactivado" : ""}</div>
                      {!s.revoked_at && <CopyField value={`${site}/r/${s.token}`} />}
                    </div>
                    {!s.revoked_at && <form action={revokeShareAction}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="asset_id" value={a.id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>Desactivar</button></form>}
                  </li>
                ))}</ul>
              )}
            </section>
          )}

          {canManage(m) && (
            <form action={deleteAssetAction}><input type="hidden" name="id" value={a.id} /><button className="btn ghost" type="submit">Quitar de la cartera</button></form>
          )}
        </div>
      </div>
    </PanelShell>
  );
}

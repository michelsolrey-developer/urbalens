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
import { assetContacts, ROLE_LABEL } from "@/lib/agency/crm";
import { adminRequestMessage, docRequestMessage, docRequests, missingDocs, type Listing } from "@/lib/agency/automations";
import { activeLinks } from "@/lib/agency/upload-links";
import { listRepresentation } from "@/lib/agency/representation";
import { powerCovers, powerRequestMessage, type Scope } from "@/lib/agency/representation-core";
import { PowerCard, ProcedureList, RequestPowerForm } from "@/components/panel/Representation";
import type { ReportSections } from "@/lib/report/types";
import { listContracts } from "@/lib/contracts/service";
import { createContractAction } from "@/app/panel/contract-actions";
import { unlinkContactAction } from "@/app/panel/crm-actions";
import { DocRequestPanel, ListingPanel, ReplyPanel } from "@/components/panel/AssetAutomations";
import { ActivityForm, LinkContactForm } from "@/components/panel/CrmForms";
import { Timeline } from "@/components/panel/Timeline";
import { FileUploader } from "@/components/panel/AssetFiles";
import { DocumentFiles, MediaGallery } from "@/components/panel/FileGallery";
import { listFiles } from "@/lib/agency/files";
import { pendingReviews, type ActivityItem } from "@/lib/agency/activity";
import { confirmDocumentAction, createUploadLinkAction } from "@/app/panel/crm-actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Expediente", robots: { index: false } };

const UUID = /^[0-9a-f-]{36}$/i;
const OP: Record<string, string> = { venta: "Venta", alquiler: "Alquiler", alquiler_temporada: "Alquiler de temporada" };
const ST: Record<string, [string, string]> = { falta: ["no", "Falta"], caducado: ["no", "Caducado"], caduca: ["warn", "Caduca pronto"], vigente: ["ok", "Vigente"], registro: ["ok", "Verificado en registro"], no_aplica: ["", "No obligatoria"] };

export default async function AssetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ generar?: string; doc?: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const m = await requireMembership(`/panel/inmuebles/${id}`);
  const sp = await searchParams;
  const a = await getAssetForMember(m, id);
  if (!a) notFound();
  const db = createAdminClient();
  const [{ data: docs }, { data: shares }, report] = await Promise.all([
    db.from("agency_documents").select("id, kind, issued_at, expires_at, summary, checks, extracted, created_at, needs_review, reviewed_at").eq("asset_id", id).order("created_at", { ascending: false }),
    db.from("agency_shares").select("id, token, agent_name, views, revoked_at, created_at").eq("asset_id", id).order("created_at", { ascending: false }),
    a.report_id ? db.from("reports").select("id, summary, sections, properties(ref_catastral, address, year_built, built_m2)").eq("id", a.report_id).single().then((r) => r.data) : Promise.resolve(null),
  ]);
  const prop = (Array.isArray(report?.properties) ? report?.properties[0] : report?.properties) as { ref_catastral: string; address: string; year_built: number | null; built_m2: number | null } | undefined;
  const [links, contracts, { data: allContacts }, { data: acts }, { data: twins }, files] = await Promise.all([
    assetContacts(m.agency.id, id),
    listContracts(m.agency.id, id),
    db.from("agency_contacts").select("id, full_name, email").eq("agency_id", m.agency.id).order("full_name").limit(500),
    db.from("agency_activities").select("id, kind, body, due_at, done_at, actor, section, created_at").eq("asset_id", id).order("created_at", { ascending: false }).limit(120),
    a.property_id || a.ref_catastral
      ? db.from("agency_assets").select("id, title, address, external_ref").eq("agency_id", m.agency.id).neq("id", id).or([a.property_id ? `property_id.eq.${a.property_id}` : null, a.ref_catastral ? `ref_catastral.eq.${a.ref_catastral}` : null].filter(Boolean).join(","))
      : Promise.resolve({ data: [] as { id: string; title: string | null; address: string | null; external_ref: string | null }[] }),
    listFiles(m.agency.id, id),
  ]);
  const docFiles = files.filter((f) => f.category === "documento");
  const mediaFiles = files.filter((f) => f.category !== "documento");
  const owner = links.find((l) => l.role === "propietario")?.contact ?? null;
  const admin = links.find((l) => l.role === "administrador")?.contact ?? null;
  const sections = (report?.sections ?? null) as ReportSections | null;
  const missing = missingDocs(a.operation as Operation, (docs ?? []) as AgencyDoc[], new Date(), sections);
  const where = prop?.address || a.address || "el inmueble";
  // Agente de documentación: lo que no consta en registros, separado por quién lo tiene, con su enlace de subida.
  const h = await headers();
  const site = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const reqs = docRequests(a.operation as Operation, (docs ?? []) as AgencyDoc[], new Date(), sections);
  const uploadLinks = await activeLinks(m.agency.id, a.id);
  const linkUrl = (aud: "propietario" | "administrador") => (uploadLinks[aud] ? `${site}/subir/${uploadLinks[aud]!.token}` : null);
  const agentName = m.email?.split("@")[0] ?? null;
  // Representación ante organismos públicos.
  const rep = await listRepresentation(m.agency.id, a.id);
  const power = rep.powers.find((p) => p.status !== "revocado" && p.status !== "rechazado") ?? null;
  const powerOwner = power?.contact_id ? links.find((l) => l.contact.id === power.contact_id)?.contact ?? owner : owner;
  const evidence = power?.evidence_file_id ? files.find((f) => f.id === power.evidence_file_id) : null;
  const powerView = power ? { ...power, link: `${site}/poder/${power.token}`, email: powerOwner?.email ?? null, phone: powerOwner?.phone ?? null, evidenceUrl: evidence?.url ?? null,
    message: powerRequestMessage({ agency: m.agency.name, legalName: m.agency.legal_name, taxId: m.agency.tax_id, owner: powerOwner?.full_name ?? null, address: where, scopes: power.scopes, link: `${site}/poder/${power.token}` }) } : null;
  const covered = { ibi: powerCovers(power, "ibi"), cedula: powerCovers(power, "cedula"), catastro: powerCovers(power, "catastro") } as Record<Scope, boolean>;
  const requests = [
    { audience: "propietario" as const, title: "Propietario", items: reqs.propietario.length, email: owner?.email ?? null, phone: owner?.phone ?? null, contactId: owner?.id ?? null, subject: `Documentación de ${where}`, link: linkUrl("propietario"), expires: uploadLinks.propietario?.expires_at ?? null, uploads: uploadLinks.propietario?.uploads ?? 0,
      message: docRequestMessage({ agency: m.agency.name, agent: agentName, owner: owner?.full_name ?? null, address: where, items: reqs.propietario, link: linkUrl("propietario") }) },
    { audience: "administrador" as const, title: "Administrador de fincas", items: reqs.administrador.length, email: admin?.email ?? null, phone: admin?.phone ?? null, contactId: admin?.id ?? null, subject: `Documentación de la comunidad · ${where}`, link: linkUrl("administrador"), expires: uploadLinks.administrador?.expires_at ?? null, uploads: uploadLinks.administrador?.uploads ?? 0,
      message: adminRequestMessage({ agency: m.agency.name, agent: agentName, owner: owner?.full_name ?? null, address: where, items: reqs.administrador, link: linkUrl("administrador") }) },
  ];
  const reviews = pendingReviews(a.id, { listing: a.listing as Listing | null, contracts, docs: docs ?? [], docLabel: (k) => DOC_LABEL[k as DocKind] ?? k });
  const alerts = (a.alerts ?? []) as Alert[];
  const list = checklist(a.operation as Operation, (docs ?? []) as AgencyDoc[], new Date(), sections);
  const sum = report?.summary as ReportSummary | undefined;
  const pending = a.report_status === "pendiente" || a.report_status === "generando";

  return (
    <PanelShell m={m} current="">
      <p style={{ margin: "0 0 8px" }}><Link href="/panel/inmuebles">← Cartera</Link></p>
      {reviews.length > 0 && (
        <div className="review-bar" role="status">
          <b>{reviews.length === 1 ? "1 tarea de los agentes de IA pendiente de revisar" : `${reviews.length} tareas de los agentes de IA pendientes de revisar`}</b>
          <ul>{reviews.map((r) => <li key={r.href + r.label}><Link href={r.href}>{r.label}</Link></li>)}</ul>
        </div>
      )}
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

      {!!twins?.length && (
        <div className="card ct-banner" role="status">Posible duplicado: el mismo inmueble está también en {twins.map((t, i) => <span key={t.id}>{i > 0 && ", "}<Link href={`/panel/inmuebles/${t.id}`}>{t.title || t.address || t.external_ref || "otro expediente"}</Link></span>)}. Revisa si debes unificarlos.</div>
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

          <section className="card stack" style={{ padding: 18 }} id="documento">
            <div className="auto-head"><div><div className="eyebrow">Lector de documentos · IA</div><h2>Documentos</h2></div></div>
            <FileUploader assetId={a.id} section="documentos" />
            <DocumentFiles files={docFiles} />
            <details open={!!sp.doc}><summary style={{ cursor: "pointer", fontSize: 13.5 }}>¿No tienes el archivo? Pega el texto del documento</summary><div style={{ marginTop: 10 }}><DocumentForm assetId={a.id} initialKind={sp.doc} key={sp.doc ?? "doc"} /></div></details>
            <div className="disc">Guardamos el original de forma privada para tu agencia y extraemos fechas e importes para cruzarlos con el Catastro. Los datos sensibles quedan pendientes de tu revisión. No es asesoramiento jurídico.</div>
          </section>

          {!!docs?.length && (
            <section className="card" style={{ padding: 18 }} id="documentos">
              <h2 style={{ fontFamily: "var(--f-display)", margin: "0 0 10px" }}>Documentos leídos</h2>
              <ul className="doclist">{docs.map((d) => (
                <li key={d.id}>
                  <div style={{ flex: 1 }}>
                    <b>{DOC_LABEL[d.kind as DocKind]}</b> <span className="muted" style={{ fontSize: 13 }}>· {new Date(d.created_at).toLocaleDateString("es-ES")}{d.issued_at ? ` · emitido ${d.issued_at}` : ""}{d.expires_at ? ` · caduca ${d.expires_at}` : ""}</span>
                    {d.summary && <p style={{ margin: "4px 0 0", fontSize: 13.5 }}>{d.summary}</p>}
                    {((d.checks ?? []) as { level: string; text: string }[]).map((c, i) => <div key={i} style={{ fontSize: 13 }}><span className={`dot ${c.level}`} style={{ marginRight: 6 }} />{c.text}</div>)}
                    {d.needs_review && !d.reviewed_at && (
                      <div className="doc-review">
                        <span className="chip warn"><i />Pendiente de revisar: datos sensibles</span>
                        <ul>{(((d.extracted as { campos?: { etiqueta: string; valor: string }[] } | null)?.campos) ?? []).map((f) => <li key={f.etiqueta}><span className="muted">{f.etiqueta}</span> <b>{f.valor}</b></li>)}</ul>
                        <form action={confirmDocumentAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="asset_id" value={a.id} /><button className="btn acc" type="submit" style={{ padding: "7px 12px" }}>Confirmar datos</button></form>
                      </div>
                    )}
                  </div>
                  <form action={deleteDocumentAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="asset_id" value={a.id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>Quitar</button></form>
                </li>
              ))}</ul>
            </section>
          )}
        </div>

        <div className="stack">
          <section className="card stack" style={{ padding: 18 }} id="multimedia">
            <div className="auto-head"><div><div className="eyebrow">Fotos y multimedia</div><h2>Fotos, planos y vídeos</h2></div>{mediaFiles.length > 0 && <span className="chip">{mediaFiles.length}</span>}</div>
            <FileUploader assetId={a.id} section="multimedia" />
            <MediaGallery files={mediaFiles} />
          </section>
          <div id="anuncio" />
          <ListingPanel assetId={a.id} initial={(a.listing ?? null) as Listing | null} hasReport={!!a.report_id} />
          <DocRequestPanel assetId={a.id} requests={requests} createLink={createUploadLinkAction} />
          <ReplyPanel assetId={a.id} />

          <section className="card stack" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Contactos del inmueble</h2>
            {links.length ? <ul className="doclist">{links.map((l) => (
              <li key={`${l.contact.id}-${l.role}`}>
                <div><Link href={`/panel/contactos/${l.contact.id}`}><b>{l.contact.full_name}</b></Link> <span className="chip">{ROLE_LABEL[l.role]}</span><div className="muted" style={{ fontSize: 13 }}>{[l.contact.email, l.contact.phone].filter(Boolean).join(" · ")}</div></div>
                <form action={unlinkContactAction}><input type="hidden" name="asset_id" value={a.id} /><input type="hidden" name="contact_id" value={l.contact.id} /><input type="hidden" name="role" value={l.role} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>Quitar</button></form>
              </li>
            ))}</ul> : <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Vincula al propietario y a los interesados: los contratos y los mensajes se rellenan con sus datos.</p>}
            <details><summary style={{ cursor: "pointer", fontSize: 14 }}>Vincular contacto</summary><div style={{ marginTop: 10 }}><LinkContactForm assetId={a.id} contacts={(allContacts ?? []).map((c) => ({ id: c.id, label: [c.full_name, c.email].filter(Boolean).join(" · ") }))} /></div></details>
          </section>

          <section className="card stack" style={{ padding: 18 }} id="representacion">
            <div className="auto-head"><div><div className="eyebrow">Representación · organismos públicos</div><h2>Trámites en nombre del propietario</h2></div></div>
            <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Con una autorización del propietario en el registro oficial de apoderamientos, la agencia pide el IBI, la cédula y la certificación catastral con su certificado digital, sin que él tenga que buscarlos.</p>
            {powerView ? <PowerCard p={powerView} /> : <RequestPowerForm assetId={a.id} owners={links.filter((l) => l.role === "propietario").map((l) => ({ id: l.contact.id, name: l.contact.full_name }))} missingLegal={!m.agency.legal_name || !m.agency.tax_id} />}
            {power?.status === "verificado" && <ProcedureList assetId={a.id} procedures={rep.procedures} covered={covered} card={{ owner: powerOwner?.full_name ?? null, ownerDoc: powerOwner?.id_doc ?? null, ownerAddress: powerOwner?.address ?? null, address: where, rc: prop?.ref_catastral ?? a.ref_catastral, legalName: m.agency.legal_name, taxId: m.agency.tax_id }} />}
          </section>

          <section className="card stack" style={{ padding: 18 }}>
            <div className="auto-head" id="contratos"><div><div className="eyebrow">Agente de contratos · IA</div><h2>Contratos</h2></div></div>
            {contracts.length ? <ul className="doclist">{contracts.map((c) => (
              <li key={c.id}><Link href={`/panel/inmuebles/${a.id}/contratos/${c.id}`}><b>{c.kind === "alquiler" ? "Alquiler de vivienda" : "Arras"}</b></Link><span className="muted" style={{ fontSize: 13 }}>{c.status} · {new Date(c.updated_at).toLocaleDateString("es-ES")}</span></li>
            ))}</ul> : <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>El agente redacta el contrato con los datos del expediente y lo comprueba; tú lo revisas y lo validas.</p>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <form action={createContractAction}><input type="hidden" name="asset_id" value={a.id} /><input type="hidden" name="kind" value="alquiler" /><button className="btn ghost" type="submit">Nuevo contrato de alquiler</button></form>
              <form action={createContractAction}><input type="hidden" name="asset_id" value={a.id} /><input type="hidden" name="kind" value="arras" /><button className="btn ghost" type="submit">Nuevo contrato de arras</button></form>
            </div>
          </section>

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

          <section className="card stack" style={{ padding: 18 }}>
            <h2 style={{ fontFamily: "var(--f-display)", margin: 0 }}>Actividad</h2>
            <ActivityForm assetId={a.id} back={`/panel/inmuebles/${a.id}`} />
            <Timeline items={(acts ?? []) as ActivityItem[]} back={`/panel/inmuebles/${a.id}`} docsComplete={missing.length === 0} />
          </section>

          {canManage(m) && (
            <form action={deleteAssetAction}><input type="hidden" name="id" value={a.id} /><button className="btn ghost" type="submit">Quitar de la cartera</button></form>
          )}
        </div>
      </div>
    </PanelShell>
  );
}

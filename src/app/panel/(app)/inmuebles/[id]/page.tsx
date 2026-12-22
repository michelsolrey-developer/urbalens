import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { canManage, getAssetForMember, requireMembership } from "@/lib/agency/service";
import { checklist, DOC_LABEL, type Alert, type AgencyDoc, type DocKind, type Operation } from "@/lib/agency/alerts";
import type { ReportSummary } from "@/lib/report/types";
import { PanelShell } from "@/components/panel/PanelShell";
import { AssignBuilding, SplitRoomsButton } from "@/components/panel/Buildings";
import { assetBuilding } from "@/lib/agency/buildings";
import { assetClient, contactOptions } from "@/lib/agency/clients";
import { AssignClient } from "@/components/panel/Clients";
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
import { DocumentFiles } from "@/components/panel/FileGallery";
import { MediaManager } from "@/components/panel/MediaManager";
import { canDeleteFile, listFiles } from "@/lib/agency/files";
import { connectedPortals, portalContext } from "@/lib/agency/portals";
import { PortalPanel } from "@/components/panel/PortalPanel";
import { FEATURES, PORTAL_IDS, PROPERTY_TYPES, portalMissing, type MarketStatus, type PortalAsset, type PortalId, type PropertyType } from "@/lib/agency/portals-core";
import { pendingReviews, type ActivityItem } from "@/lib/agency/activity";
import { completeTaskAction, confirmDocumentAction, createUploadLinkAction } from "@/app/panel/crm-actions";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";
import { VisitPrep, VisitSummary } from "@/components/panel/VisitPrep";
import { VisitComplete } from "@/components/panel/VisitComplete";
import { currentFeatures } from "@/lib/agency/features";
import { contactLinks, nextVisit, prepFacts, prepQuestions } from "@/lib/agency/visit-core";
import { ownerLinks, selectionFor } from "@/lib/agency/selection";
import { canSend, listConnections } from "@/lib/agency/connections";
import { Candidates } from "@/components/panel/Candidates";
import { can } from "@/lib/agency/roles-core";
import { OwnerProposal } from "@/components/panel/OwnerProposal";
import { proposalContext, listProposals } from "@/lib/agency/captacion";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Property file" : "Expediente", robots: { index: false } };
}

const UUID = /^[0-9a-f-]{36}$/i;
const OP: Record<string, [string, string]> = { venta: ["Venta", "Sale"], alquiler: ["Alquiler", "Rental"], alquiler_temporada: ["Alquiler de temporada", "Seasonal rental"] };
const ST: Record<string, [string, string, string]> = { falta: ["no", "Falta", "Missing"], caducado: ["no", "Caducado", "Expired"], caduca: ["warn", "Caduca pronto", "Expiring soon"], vigente: ["ok", "Vigente", "Valid"], registro: ["ok", "Verificado en registro", "Verified in registry"], no_aplica: ["", "No obligatoria", "Not required"] };

export default async function AssetPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ generar?: string; doc?: string; vista?: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const m = await requireMembership(`/panel/inmuebles/${id}`);
  const sp = await searchParams;
  const lang = await getLang();
  const t = makeT(lang);
  const L = (x: string | null | undefined) => tr(x, lang);
  const loc = locale(lang);
  const a = await getAssetForMember(m, id);
  if (!a) notFound();
  const db = createAdminClient();
  // Todo lo de la ficha depende solo del inmueble: se pide a la vez, en una sola tanda (sin cascada).
  const [{ data: docs }, { data: shares }, report, links, contracts, { data: allContacts }, { data: acts }, { data: twins }, files, portal, { data: feedAg }, connected, uploadLinks, rep, h, bInfo, cInfo, cContacts] = await Promise.all([
    db.from("agency_documents").select("id, kind, issued_at, expires_at, summary, checks, extracted, created_at, needs_review, reviewed_at").eq("agency_id", m.agency.id).eq("asset_id", id).order("created_at", { ascending: false }),
    db.from("agency_shares").select("id, token, agent_name, views, revoked_at, created_at").eq("agency_id", m.agency.id).eq("asset_id", id).order("created_at", { ascending: false }),
    a.report_id ? db.from("reports").select("id, summary, sections, properties(ref_catastral, address, year_built, built_m2)").eq("id", a.report_id).single().then((r) => r.data) : Promise.resolve(null),
    assetContacts(m.agency.id, id),
    listContracts(m.agency.id, id),
    db.from("agency_contacts").select("id, full_name, email").eq("agency_id", m.agency.id).order("full_name").limit(500),
    db.from("agency_activities").select("id, kind, body, due_at, done_at, actor, section, created_at").eq("agency_id", m.agency.id).eq("asset_id", id).order("created_at", { ascending: false }).limit(120),
    a.property_id || a.ref_catastral
      ? db.from("agency_assets").select("id, title, address, external_ref").eq("agency_id", m.agency.id).neq("id", id).or([a.property_id ? `property_id.eq.${a.property_id}` : null, a.ref_catastral ? `ref_catastral.eq.${a.ref_catastral}` : null].filter(Boolean).join(","))
      : Promise.resolve({ data: [] as { id: string; title: string | null; address: string | null; external_ref: string | null }[] }),
    listFiles(m.agency.id, id),
    portalContext(m.agency.id, id),
    db.from("agencies").select("feed_token").eq("id", m.agency.id).single(),
    connectedPortals(m.agency.id),
    activeLinks(m.agency.id, a.id),
    listRepresentation(m.agency.id, a.id),
    headers(),
    assetBuilding(m.agency.id, a),
    assetClient(m.agency.id, a),
    can(m.role, "escribir") ? contactOptions(m.agency.id) : Promise.resolve([]),
  ]);
  const prop = (Array.isArray(report?.properties) ? report?.properties[0] : report?.properties) as { ref_catastral: string; address: string; year_built: number | null; built_m2: number | null } | undefined;
  const withPerm = files.map((f) => ({ ...f, canDelete: canDeleteFile(m, f) }));
  const docFiles = withPerm.filter((f) => f.category === "documento");
  const mediaFiles = withPerm.filter((f) => f.category !== "documento");
  const owner = links.find((l) => l.role === "propietario")?.contact ?? null;
  const admin = links.find((l) => l.role === "administrador")?.contact ?? null;
  const sections = (report?.sections ?? null) as ReportSections | null;
  const missing = missingDocs(a.operation as Operation, (docs ?? []) as AgencyDoc[], new Date(), sections);
  const where = prop?.address || a.address || "el inmueble";
  // Agente de documentación: lo que no consta en registros, separado por quién lo tiene, con su enlace de subida.
  const site = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const reqs = docRequests(a.operation as Operation, (docs ?? []) as AgencyDoc[], new Date(), sections);
  const linkUrl = (aud: "propietario" | "administrador") => (uploadLinks[aud] ? `${site}/subir/${uploadLinks[aud]!.token}` : null);
  const agentName = m.email?.split("@")[0] ?? null;
  // Representación ante organismos públicos.
  const power = rep.powers.find((p) => p.status !== "revocado" && p.status !== "rechazado") ?? null;
  const powerOwner = power?.contact_id ? links.find((l) => l.contact.id === power.contact_id)?.contact ?? owner : owner;
  const evidence = power?.evidence_file_id ? files.find((f) => f.id === power.evidence_file_id) : null;
  const powerView = power ? { ...power, link: `${site}/poder/${power.token}`, email: powerOwner?.email ?? null, phone: powerOwner?.phone ?? null, evidenceUrl: evidence?.url ?? null,
    message: powerRequestMessage({ agency: m.agency.name, legalName: m.agency.legal_name, taxId: m.agency.tax_id, owner: powerOwner?.full_name ?? null, address: where, scopes: power.scopes, link: `${site}/poder/${power.token}` }) } : null;
  const covered = { ibi: powerCovers(power, "ibi"), cedula: powerCovers(power, "cedula"), catastro: powerCovers(power, "catastro") } as Record<Scope, boolean>;
  const requests = [
    { audience: "propietario" as const, title: t("Propietario", "Owner"), items: reqs.propietario.length, email: owner?.email ?? null, phone: owner?.phone ?? null, contactId: owner?.id ?? null, subject: `Documentación de ${where}`, link: linkUrl("propietario"), expires: uploadLinks.propietario?.expires_at ?? null, uploads: uploadLinks.propietario?.uploads ?? 0,
      message: docRequestMessage({ agency: m.agency.name, agent: agentName, owner: owner?.full_name ?? null, address: where, items: reqs.propietario, link: linkUrl("propietario") }) },
    { audience: "administrador" as const, title: t("Administrador de fincas", "Property manager"), items: reqs.administrador.length, email: admin?.email ?? null, phone: admin?.phone ?? null, contactId: admin?.id ?? null, subject: `Documentación de la comunidad · ${where}`, link: linkUrl("administrador"), expires: uploadLinks.administrador?.expires_at ?? null, uploads: uploadLinks.administrador?.uploads ?? 0,
      message: adminRequestMessage({ agency: m.agency.name, agent: agentName, owner: owner?.full_name ?? null, address: where, items: reqs.administrador, link: linkUrl("administrador") }) },
  ];
  const reviews = pendingReviews(a.id, { listing: a.listing as Listing | null, contracts, docs: docs ?? [], docLabel: (k) => DOC_LABEL[k as DocKind] ?? k });
  const alerts = (a.alerts ?? []) as Alert[];
  const list = checklist(a.operation as Operation, (docs ?? []) as AgencyDoc[], new Date(), sections);
  const sum = report?.summary as ReportSummary | undefined;
  const pending = a.report_status === "pendiente" || a.report_status === "generando";
  // Preparar la visita: la próxima visita de la agenda, el propietario y los datos oficiales.
  const prep = sp.vista === "preparar";
  const onSite = sp.vista === "visita";
  const cands = sp.vista === "candidatos";
  const offer = sp.vista === "propuesta";
  const [pCtx, pRows] = offer ? await Promise.all([proposalContext(m, a), listProposals(m.agency.id, a.id)]) : [null, []];
  // Selección de candidatos: solo se calcula al abrir esa pestaña.
  const [sel, oLinks, conns] = cands ? await Promise.all([selectionFor(m, a), ownerLinks(m.agency.id, a.id), listConnections(m.agency.id)]) : [null, [], []];
  const visit = nextVisit((acts ?? []) as ActivityItem[]);

  return (
    <PanelShell m={m} current="">
      <p style={{ margin: "0 0 8px" }}><Link href="/panel/inmuebles">{t("← Cartera", "← Portfolio")}</Link></p>
      {reviews.length > 0 && (
        <div className="review-bar" role="status">
          <b>{reviews.length === 1 ? t("1 tarea de los agentes de IA pendiente de revisar", "1 AI agent task awaiting review") : t(`${reviews.length} tareas de los agentes de IA pendientes de revisar`, `${reviews.length} AI agent tasks awaiting review`)}</b>
          <ul>{reviews.map((r) => <li key={r.href + r.label}><Link href={r.href}>{L(r.label)}</Link></li>)}</ul>
        </div>
      )}
      <div className="rep-head" style={{ paddingTop: 0 }}>
        <div>
          <div className="eyebrow">{t(...(OP[a.operation ?? "venta"] ?? OP.venta))}{a.external_ref ? ` · Ref. ${a.external_ref}` : ""}</div>
          <h1 style={{ fontFamily: "var(--f-display)", fontSize: "clamp(28px,4vw,42px)", margin: "6px 0" }}>{a.title || prop?.address || a.address || a.ref_catastral}</h1>
          <div className="muted">{[prop?.address && a.title ? prop.address : null, a.floor && `${t("Planta", "Floor")} ${a.floor}`, a.door && `${t("Puerta", "Door")} ${a.door}`, prop?.ref_catastral && `${t("Ref. catastral", "Cadastral ref.")} ${prop.ref_catastral}`].filter(Boolean).join(" · ")}</div>
        </div>
        <div className="facts">
          <div><b className="num">{a.price ? eur(Number(a.price), lang) : "—"}</b><span>{a.operation === "venta" ? t("Precio", "Price") : t("Renta mensual", "Monthly rent")}</span></div>
          <div><b className="num">{a.m2 ? `${a.m2} m²` : "—"}</b><span>{t("Anunciados", "Advertised")}</span></div>
          <div><b className="num">{prop?.built_m2 ? `${prop.built_m2} m²` : "—"}</b><span>{t("Catastro", "Cadastre")}</span></div>
          <div><b className="num">{prop?.year_built ?? "—"}</b><span>{t("Construcción", "Year built")}</span></div>
        </div>
      </div>

      {pending && <ProcessQueue pending={1} auto={sp.generar === "1" || a.report_status === "pendiente"} />}
      {a.report_status === "error" && (
        <div className="card" style={{ padding: 14, marginBottom: 14, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span className="dot red" /><span>{a.report_error ? L(a.report_error) : t("No se pudo generar el informe.", "Couldn't generate the report.")}</span>
          <form action={retryAssetAction}><input type="hidden" name="id" value={a.id} /><button className="btn ghost" type="submit">{t("Reintentar", "Retry")}</button></form>
        </div>
      )}

      {!!twins?.length && (
        <div className="card ct-banner" role="status">{t("Posible duplicado: el mismo inmueble está también en", "Possible duplicate: the same property is also in")} {twins.slice(0, 3).map((x, i) => <span key={x.id}>{i > 0 && ", "}<Link href={`/panel/inmuebles/${x.id}`}>{x.title || x.address || x.external_ref || t("otro expediente", "another file")}</Link></span>)}{twins.length > 3 && t(` y ${twins.length - 3} más`, ` and ${twins.length - 3} more`)}. {t("Revisa si debes unificarlos.", "Check whether you should merge them.")}</div>
      )}
      <div className="auto-tabs vp-tabs" role="tablist" aria-label={t("Vista de la ficha", "File view")}>
        <Link href={`/panel/inmuebles/${a.id}`} role="tab" aria-selected={!prep && !onSite && !cands && !offer} className="bo-tab">{t("Expediente", "File")}</Link>
        <Link href={`/panel/inmuebles/${a.id}?vista=propuesta`} role="tab" aria-selected={offer} className="bo-tab">{a.stage === "captacion" ? t("Propuesta · captación", "Proposal · acquisition") : t("Propuesta al propietario", "Owner proposal")}</Link>
        <Link href={`/panel/inmuebles/${a.id}?vista=preparar`} role="tab" aria-selected={prep} className="bo-tab">{t("Preparar la visita", "Prepare the viewing")}</Link>
        <Link href={`/panel/inmuebles/${a.id}?vista=visita`} role="tab" aria-selected={onSite} className="bo-tab">{t("En la visita", "At the viewing")}</Link>
        <Link href={`/panel/inmuebles/${a.id}?vista=candidatos`} role="tab" aria-selected={cands} className="bo-tab">{t("Candidatos y ofertas", "Candidates and offers")}</Link>
      </div>
      {offer && pCtx ? (
        <OwnerProposal lang={lang} assetId={a.id} stage={a.stage ?? "cartera"} ctx={pCtx} rows={pRows} site={site} canWrite={can(m.role, "escribir")} />
      ) : cands && sel ? (
        <Candidates lang={lang} sel={sel} links={oLinks} site={site} canSend={conns.some(canSend)}
          asset={{ id: a.id, operation: a.operation, price: a.price == null ? null : Number(a.price), chosen_reason: a.chosen_reason ?? null, chosen_at: a.chosen_at ?? null }} />
      ) : onSite ? (() => {
        const feats = currentFeatures(a);
        const labels = [
          feats.property_type && PROPERTY_TYPES[feats.property_type][lang],
          feats.bedrooms != null && t(`${feats.bedrooms} hab.`, `${feats.bedrooms} bed.`),
          feats.bathrooms != null && t(`${feats.bathrooms} ${feats.bathrooms === 1 ? "baño" : "baños"}`, `${feats.bathrooms} bath.`),
          ...feats.features.map((k) => FEATURES[k][lang]),
        ].filter((x): x is string => !!x);
        const holders = Object.fromEntries([...reqs.propietario.map((x) => [x.kind, "propietario"]), ...reqs.administrador.map((x) => [x.kind, "administrador"])]) as Record<string, "propietario" | "administrador">;
        return (
          <div className="vp">
            <VisitComplete assetId={a.id} photos={portal.photos} current={{ ...feats, labels }} />
            <VisitSummary lang={lang} photos={portal.photos} features={labels} holders={holders}
              docsOk={list.filter((d) => d.status === "vigente" || d.status === "registro").length}
              portalMissing={portalMissing({ ...a, features: feats.features, market_status: a.market_status ?? "disponible" } as PortalAsset, portal.photos)}
              pending={list.filter((d) => d.status === "falta" || d.status === "caducado").map((d) => ({ kind: d.kind, label: d.label }))}
              listingHref={`/panel/inmuebles/${a.id}#anuncio`}
              visit={visit ? { id: visit.id, back: `/panel/inmuebles/${a.id}` } : null} done={completeTaskAction}
              requestPanel={<DocRequestPanel assetId={a.id} requests={requests.filter((r) => r.items > 0)} createLink={createUploadLinkAction} />} />
          </div>
        );
      })() : prep ? (
        <VisitPrep lang={lang} address={prop?.address || a.address || null}
          visit={visit?.due_at ? { when: new Date(visit.due_at).toLocaleString(loc, { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }), body: L(visit.body) } : null}
          contact={owner ? { name: owner.full_name, phone: owner.phone ?? null, email: owner.email ?? null, links: contactLinks(owner.phone, prop?.address || a.address) } : null}
          facts={prepFacts({ builtM2: prop?.built_m2 ?? null, yearBuilt: prop?.year_built ?? null, ref: prop?.ref_catastral ?? a.ref_catastral, floor: a.floor, door: a.door, sections })}
          questions={prepQuestions({ sections, advertisedM2: a.m2 ? Number(a.m2) : null, builtM2: prop?.built_m2 ?? null })}
          docs={list} reportPending={pending}
          holders={Object.fromEntries([...reqs.propietario.map((x) => [x.kind, "propietario"]), ...reqs.administrador.map((x) => [x.kind, "administrador"])])}
          requestPanel={<DocRequestPanel assetId={a.id} requests={requests.filter((r) => r.items > 0)} createLink={createUploadLinkAction} />}
          startHref={`/panel/inmuebles/${a.id}?vista=visita`} />
      ) : (
      <div className="two">
        <div className="stack">
          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ margin: "0 0 10px" }}>{t("Alertas", "Alerts")}</h2>
            {alerts.length ? <ul className="issues">{alerts.map((x) => <li key={x.code}><span className={`dot ${x.level}`} /><span>{L(x.text)}{x.doc && <> · <Link href={`?doc=${x.doc}#documento`}>{t("Añadir", "Add")}</Link></>}{x.code.startsWith("rechazado-") && <> · <Link href={`/panel/asistente?pregunta=${encodeURIComponent(t(`¿Por qué se ha rechazado el documento «${L(DOC_LABEL[x.doc as DocKind] ?? x.doc ?? "")}» del inmueble ${a.title || a.address || a.ref_catastral} (id ${a.id})?`, `Why was the «${L(DOC_LABEL[x.doc as DocKind] ?? x.doc ?? "")}» document for the property ${a.title || a.address || a.ref_catastral} (id ${a.id}) rejected?`))}`}>{t("Pregunta al asistente por qué", "Ask the assistant why")}</Link></>}</span></li>)}</ul>
              : <p className="muted" style={{ margin: 0 }}>{a.report_id ? t("Sin alertas: el expediente está completo y vigente.", "No alerts: the file is complete and up to date.") : t("Las alertas aparecerán cuando el informe esté listo.", "Alerts will appear once the report is ready.")}</p>}
          </section>

          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ margin: "0 0 10px" }}>{t("Expediente", "File")}</h2>
            <ul className="doclist">{list.map((d) => {
              const [cls, es, en] = ST[d.status];
              const label = t(es, en);
              return (
                <li key={d.kind}>
                  <div><b>{L(d.label)}</b>{d.required && <span className="muted"> · {t("requerido", "required")}</span>}<div className="muted t-13">{d.expires ? t(`Caduca el ${d.expires}`, `Expires on ${d.expires}`) : L(d.why ?? "")}</div></div>
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>{(d.status !== "falta" || d.required) && <span className={`chip ${cls}`}><i />{label}</span>}<Link href={`?doc=${d.kind}#documento`} className="t-13">{d.status === "falta" ? t("Añadir", "Add") : t("Actualizar", "Update")}</Link></span>
                </li>
              );
            })}</ul>
          </section>

          <section className="card stack" style={{ padding: 18 }} id="documento">
            <div className="auto-head"><div><div className="eyebrow">{t("Lector de documentos · IA", "Document reader · AI")}</div><h2>{t("Documentos", "Documents")}</h2></div></div>
            <FileUploader assetId={a.id} section="documentos" />
            <DocumentFiles files={docFiles} lang={lang} />
            <details open={!!sp.doc}><summary style={{ cursor: "pointer", fontSize: 14 }}>{t("¿No tienes el archivo? Pega el texto del documento", "Don't have the file? Paste the document text")}</summary><div style={{ marginTop: 10 }}><DocumentForm assetId={a.id} initialKind={sp.doc} key={sp.doc ?? "doc"} /></div></details>
            <div className="disc">{t("Guardamos el original de forma privada para tu agencia y extraemos fechas e importes para cruzarlos con el Catastro. Los datos sensibles quedan pendientes de tu revisión. No es asesoramiento jurídico.", "We store the original privately for your agency and extract dates and amounts to check them against the Cadastre. Sensitive data waits for your review. Not legal advice.")}</div>
          </section>

          {!!docs?.length && (
            <section className="card" style={{ padding: 18 }} id="documentos">
              <h2 style={{ margin: "0 0 10px" }}>{t("Documentos leídos", "Documents read")}</h2>
              <ul className="doclist">{docs.map((d) => (
                <li key={d.id}>
                  <div style={{ flex: 1 }}>
                    <b>{L(DOC_LABEL[d.kind as DocKind])}</b> <span className="muted t-13">· {new Date(d.created_at).toLocaleDateString(loc)}{d.issued_at ? ` · ${t("emitido", "issued")} ${d.issued_at}` : ""}{d.expires_at ? ` · ${t("caduca", "expires")} ${d.expires_at}` : ""}</span>
                    {d.summary && <p style={{ margin: "4px 0 0", fontSize: 14 }}>{d.summary}</p>}
                    {((d.checks ?? []) as { level: string; text: string }[]).map((c, i) => <div key={i} className="t-13"><span className={`dot ${c.level}`} style={{ marginRight: 6 }} />{L(c.text)}</div>)}
                    {d.needs_review && !d.reviewed_at && (
                      <div className="doc-review">
                        <span className="chip warn"><i />{t("Pendiente de revisar: datos sensibles", "Awaiting review: sensitive data")}</span>
                        <ul>{(((d.extracted as { campos?: { etiqueta: string; valor: string }[] } | null)?.campos) ?? []).map((f) => <li key={f.etiqueta}><span className="muted">{f.etiqueta}</span> <b>{f.valor}</b></li>)}</ul>
                        <form action={confirmDocumentAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="asset_id" value={a.id} /><button className="btn acc" type="submit" style={{ padding: "7px 12px" }}>{t("Confirmar datos", "Confirm data")}</button></form>
                      </div>
                    )}
                  </div>
                  <form action={deleteDocumentAction}><input type="hidden" name="id" value={d.id} /><input type="hidden" name="asset_id" value={a.id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>{t("Quitar", "Remove")}</button></form>
                </li>
              ))}</ul>
            </section>
          )}
        </div>

        <div className="stack">
          <section className="card stack" style={{ padding: 18 }} id="multimedia">
            <div className="auto-head"><div><div className="eyebrow">{t("Fotos y multimedia", "Photos and media")}</div><h2>{t("Fotos, planos y vídeos", "Photos, floor plans and videos")}</h2></div>{mediaFiles.length > 0 && <span className="chip">{mediaFiles.length}</span>}</div>
            <FileUploader assetId={a.id} section="multimedia" />
            <MediaManager assetId={a.id} files={mediaFiles} />
          </section>
          <div id="anuncio" />
          <ListingPanel assetId={a.id} initial={(a.listing ?? null) as Listing | null} hasReport={!!a.report_id} />
          <PortalPanel assetId={a.id} portals={PORTAL_IDS.map((p) => ({ portal: p, connected: connected.includes(p) }))} photos={portal.photos} feedReady={!!feedAg?.feed_token} suggested={portal.suggested}
            asset={{ price: a.price ? Number(a.price) : null, operation: a.operation, listing: (a.listing ?? null) as Listing | null }}
            initial={{ property_type: (a.property_type ?? null) as PropertyType | null, bedrooms: a.bedrooms ?? null, bathrooms: a.bathrooms ?? null, postcode: a.postcode ?? null, features: (a.features ?? []) as string[], market_status: (a.market_status ?? "disponible") as MarketStatus, publish_portals: !!a.publish_portals, portals: (a.portals ?? null) as PortalId[] | null }} />
          <DocRequestPanel assetId={a.id} requests={requests} createLink={createUploadLinkAction} />
          <ReplyPanel assetId={a.id} />

          <section className="card stack" style={{ padding: 18 }} id="propietario">
            <h2 style={{ margin: 0 }}>{t("Propietario", "Owner")}</h2>
            {cInfo.client ? <p className="t-14" style={{ margin: 0 }}>{t("De", "Owned by")} <Link href={`/panel/clientes/${cInfo.client.id}`}><b>{cInfo.client.name}</b></Link>{cInfo.fromBuilding && <span className="muted"> · {t(`lo hereda del edificio ${cInfo.fromBuilding.name}`, `inherited from the building ${cInfo.fromBuilding.name}`)}</span>}</p>
              : <p className="muted t-14" style={{ margin: 0 }}>{t("Aún no tiene cliente.", "No client yet.")}</p>}
            {a.parent_id ? <p className="muted t-14" style={{ margin: 0 }}>{t("Las habitaciones son del cliente de su piso: cámbialo en el piso.", "Rooms belong to their flat's client: change it on the flat.")}</p>
              : can(m.role, "escribir") ? <AssignClient key={cInfo.client?.id ?? "-"} assetId={a.id} current={cInfo.client?.id ?? null} options={cInfo.options} contacts={cContacts} back={`/panel/inmuebles/${a.id}`} /> : null}
          </section>

          <section className="card stack" style={{ padding: 18 }} id="edificio">
            <h2 style={{ margin: 0 }}>{a.parent_id ? t("Habitación de un piso", "Room in a flat") : t("Edificio y habitaciones", "Building and rooms")}</h2>
            {a.parent_id ? <p className="muted t-14" style={{ margin: 0 }}>{t("Esta habitación es parte de un piso: tiene su contrato y sus cobros, y comparte el informe del piso.", "This room is part of a flat: it has its own lease and payments, and shares the flat's report.")} <Link href={`/panel/inmuebles/${a.parent_id}`}>{t("Abrir el piso", "Open the flat")}</Link></p> : <>
              {bInfo.building && <p className="t-14" style={{ margin: 0 }}>{t("Parte de", "Part of")} <Link href={`/panel/edificios/${bInfo.building.id}`}><b>{bInfo.building.name}</b></Link></p>}
              {bInfo.buildings.length > 0 ? <AssignBuilding assetId={a.id} current={bInfo.building?.id ?? null} buildings={bInfo.buildings} />
                : <p className="muted t-14" style={{ margin: 0 }}>{t("Agrupa los inmuebles de una misma finca en un edificio desde Inmuebles › Edificios.", "Group the units of one parcel into a building from Portfolio › Buildings.")}</p>}
              {bInfo.rooms.length > 0 ? <div className="stack" style={{ gap: 6 }}>
                <b className="t-14">{t(`Alquilado por habitaciones (${bInfo.rooms.length})`, `Rented by the room (${bInfo.rooms.length})`)}</b>
                <ul className="doclist">{bInfo.rooms.map((r) => <li key={r.id}><div><Link href={`/panel/inmuebles/${r.id}`}><b>{r.name}</b></Link><div className="muted t-13">{[r.m2 && `${r.m2} m²`, r.rent && `${eur(Number(r.rent), lang)}${t("/mes", "/mo")}`].filter(Boolean).join(" · ")}</div></div></li>)}</ul>
              </div> : (!a.property_type || ["piso", "atico", "duplex", "estudio", "casa", "chalet"].includes(a.property_type)) && a.operation !== "venta" && can(m.role, "escribir")
                ? <div><SplitRoomsButton assetId={a.id} label={a.title || a.address || t("Piso", "Flat")} m2={a.m2 ? Number(a.m2) : null} /></div> : null}
            </>}
          </section>

          <section className="card stack" style={{ padding: 18 }}>
            <h2 style={{ margin: 0 }}>{t("Contactos del inmueble", "Property contacts")}</h2>
            {links.length ? <ul className="doclist">{links.map((l) => (
              <li key={`${l.contact.id}-${l.role}`}>
                <div><Link href={`/panel/contactos/${l.contact.id}`}><b>{l.contact.full_name}</b></Link> <span className="chip">{L(ROLE_LABEL[l.role])}</span><div className="muted t-13">{[l.contact.email, l.contact.phone].filter(Boolean).join(" · ")}</div></div>
                <form action={unlinkContactAction}><input type="hidden" name="asset_id" value={a.id} /><input type="hidden" name="contact_id" value={l.contact.id} /><input type="hidden" name="role" value={l.role} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>{t("Quitar", "Remove")}</button></form>
              </li>
            ))}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("Vincula al propietario y a los interesados: los contratos y los mensajes se rellenan con sus datos.", "Link the owner and interested parties: contracts and messages are filled in with their details.")}</p>}
            <details><summary style={{ cursor: "pointer", fontSize: 14 }}>{t("Vincular contacto", "Link contact")}</summary><div style={{ marginTop: 10 }}><LinkContactForm assetId={a.id} contacts={(allContacts ?? []).map((c) => ({ id: c.id, label: [c.full_name, c.email].filter(Boolean).join(" · ") }))} /></div></details>
          </section>

          <section className="card stack" style={{ padding: 18 }} id="representacion">
            <div className="auto-head"><div><div className="eyebrow">{t("Representación · organismos públicos", "Representation · public bodies")}</div><h2>{t("Trámites en nombre del propietario", "Procedures on the owner's behalf")}</h2></div></div>
            <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("Con una autorización del propietario en el registro oficial de apoderamientos, la agencia pide el IBI, la cédula y la certificación catastral con su certificado digital, sin que él tenga que buscarlos.", "With the owner's authorisation in the official power-of-attorney registry, the agency requests the property tax bill, the habitability certificate and the cadastral certificate with its digital certificate, without the owner having to find them.")}</p>
            {powerView ? <PowerCard p={powerView} /> : <RequestPowerForm assetId={a.id} owners={links.filter((l) => l.role === "propietario").map((l) => ({ id: l.contact.id, name: l.contact.full_name }))} missingLegal={!m.agency.legal_name || !m.agency.tax_id} />}
            {power?.status === "verificado" && <ProcedureList assetId={a.id} procedures={rep.procedures} covered={covered} card={{ owner: powerOwner?.full_name ?? null, ownerDoc: powerOwner?.id_doc ?? null, ownerAddress: powerOwner?.address ?? null, address: where, rc: prop?.ref_catastral ?? a.ref_catastral, legalName: m.agency.legal_name, taxId: m.agency.tax_id }} />}
          </section>

          <section className="card stack" style={{ padding: 18 }}>
            <div className="auto-head" id="contratos"><div><div className="eyebrow">{t("Agente de contratos · IA", "Contracts agent · AI")}</div><h2>{t("Contratos", "Contracts")}</h2></div></div>
            {contracts.length ? <ul className="doclist">{contracts.map((c) => (
              <li key={c.id}><Link href={`/panel/inmuebles/${a.id}/contratos/${c.id}`}><b>{c.kind === "alquiler" ? t("Alquiler de vivienda", "Residential lease") : t("Arras", "Deposit contract")}</b></Link><span className="muted t-13">{L(c.status)} · {new Date(c.updated_at).toLocaleDateString(loc)}</span></li>
            ))}</ul> : <p className="muted" style={{ margin: 0, fontSize: 14 }}>{t("El agente redacta el contrato con los datos del expediente y lo comprueba; tú lo revisas y lo validas.", "The agent drafts the contract with the file's data and checks it; you review and validate it.")}</p>}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <form action={createContractAction}><input type="hidden" name="asset_id" value={a.id} /><input type="hidden" name="kind" value="alquiler" /><button className="btn ghost" type="submit">{t("Nuevo contrato de alquiler", "New lease")}</button></form>
              <form action={createContractAction}><input type="hidden" name="asset_id" value={a.id} /><input type="hidden" name="kind" value="arras" /><button className="btn ghost" type="submit">{t("Nuevo contrato de arras", "New deposit contract")}</button></form>
            </div>
          </section>

          <section className="card" style={{ padding: 18 }}>
            <h2 style={{ margin: "0 0 10px" }}>{t("Informe del inmueble", "Property report")}</h2>
            {sum ? (
              <>
                <div className="lights" style={{ marginBottom: 10 }}>
                  <div className="light r"><b className="num">{sum.red}</b><span>{t("Rojas", "Red")}</span></div>
                  <div className="light a"><b className="num">{sum.amber}</b><span>{t("Ámbar", "Amber")}</span></div>
                  <div className="light g"><b className="num">{sum.green}</b><span>{t("Verdes", "Green")}</span></div>
                </div>
                <ul className="issues t-14">{sum.issues.slice(0, 4).map((i, k) => <li key={k}><span className={`dot ${i.level}`} /><span>{L(i.text)}</span></li>)}</ul>
                <p style={{ margin: "10px 0 0" }}><Link href={`/informe/${report!.id}`} target="_blank">{t("Ver informe completo", "See full report")}</Link></p>
              </>
            ) : <p className="muted" style={{ margin: 0 }}>{pending ? t("Generando…", "Generating…") : t("Sin informe todavía.", "No report yet.")}</p>}
            {a.operation !== "venta" && <p style={{ margin: "10px 0 0", fontSize: 14 }}><Link href="/alquiler">{t("Comprobar la renta con el índice de referencia", "Check the rent against the reference index")}</Link></p>}
          </section>

          {a.report_id && (
            <section className="stack">
              <h2 style={{ margin: "8px 0 0" }}>{t("Compartir con tu marca", "Share with your branding")}</h2>
              <ShareForm assetId={a.id} defaultAgent={m.email ?? ""} />
              {!!shares?.length && (
                <ul className="doclist">{shares.map((s) => (
                  <li key={s.id}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="muted t-13">{new Date(s.created_at).toLocaleDateString(loc)} · {s.views} {t("visita(s)", "view(s)")}{s.agent_name ? ` · ${s.agent_name}` : ""}{s.revoked_at ? ` · ${t("desactivado", "disabled")}` : ""}</div>
                      {!s.revoked_at && <CopyField value={`${site}/r/${s.token}`} />}
                    </div>
                    {!s.revoked_at && <form action={revokeShareAction}><input type="hidden" name="id" value={s.id} /><input type="hidden" name="asset_id" value={a.id} /><button className="btn ghost" type="submit" style={{ padding: "6px 10px" }}>{t("Desactivar", "Disable")}</button></form>}
                  </li>
                ))}</ul>
              )}
            </section>
          )}

          <section className="card stack" style={{ padding: 18 }}>
            <h2 style={{ margin: 0 }}>{t("Actividad", "Activity")}</h2>
            <ActivityForm assetId={a.id} back={`/panel/inmuebles/${a.id}`} />
            <Timeline items={(acts ?? []) as ActivityItem[]} back={`/panel/inmuebles/${a.id}`} docsComplete={missing.length === 0} lang={lang} />
          </section>

          {canManage(m) && (
            <form action={deleteAssetAction}><input type="hidden" name="id" value={a.id} /><button className="btn ghost" type="submit">{t("Quitar de la cartera", "Remove from portfolio")}</button></form>
          )}
        </div>
      </div>
      )}
    </PanelShell>
  );
}

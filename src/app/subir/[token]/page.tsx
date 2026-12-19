import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { linkContext } from "@/lib/agency/upload-links";
import { docRequests } from "@/lib/agency/automations";
import type { AgencyDoc, Operation } from "@/lib/agency/alerts";
import type { ReportSections } from "@/lib/report/types";
import { FileUploader } from "@/components/panel/AssetFiles";
import { Suspense } from "react";
import { LangSwitch } from "@/components/LangSwitch";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Send documents" : "Enviar documentación", robots: { index: false } };
}

/** Página sin cuenta para que el propietario o el administrador entreguen la documentación. */
export default async function UploadPage({ params }: { params: Promise<{ token: string }> }) {
  const c = await linkContext((await params).token);
  if (!c) notFound();
  const db = createAdminClient();
  const [{ data: asset }, { data: docs }, { data: sent }] = await Promise.all([
    db.from("agency_assets").select("operation, report_id").eq("agency_id", c.link.agency_id).eq("id", c.asset.id).single(),
    db.from("agency_documents").select("kind, issued_at, expires_at, created_at, extracted").eq("agency_id", c.link.agency_id).eq("asset_id", c.asset.id),
    db.from("agency_files").select("name, doc_kind, created_at").eq("agency_id", c.link.agency_id).eq("link_id", c.link.id).order("created_at", { ascending: false }),
  ]);
  const sections = asset?.report_id ? ((await db.from("reports").select("sections").eq("id", asset.report_id).single()).data?.sections as ReportSections | undefined) : undefined;
  const pending = docRequests((asset?.operation ?? "venta") as Operation, (docs ?? []) as AgencyDoc[], new Date(), sections)[c.link.audience];
  const a = c.agency;
  const lang = await getLang();
  const t = makeT(lang);
  return (
    <div className="sb-page" style={{ "--brand": a.brand_color } as React.CSSProperties}>
      <header className="sb-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a.logo_url ? <img src={a.logo_url} alt={a.name} /> : <b>{a.name}</b>}
        <Suspense><LangSwitch /></Suspense>
      </header>
      <main className="sb-main">
        <div className="eyebrow">{t("Documentación del inmueble", "Property documents")}</div>
        <h1>{c.asset.title || c.asset.address || t("Inmueble", "Property")}</h1>
        <p className="muted">{c.link.audience === "propietario" ? t(`${a.name} te pide estos documentos para la venta o el alquiler de tu vivienda.`, `${a.name} is asking you for these documents for the sale or letting of your home.`) : t(`${a.name} solicita, por encargo de la propiedad, esta documentación de la comunidad.`, `${a.name} is requesting these residents' association documents on behalf of the owner.`)} {t("Puedes subir un PDF o una foto legible desde el móvil; no hace falta registrarse.", "You can upload a PDF or a clear photo from your phone; no need to sign up.")}</p>
        {pending.length ? (
          <ul className="sb-list">{pending.map((p) => <li key={p.kind}><b>{tr(p.label, lang)}</b><span>{tr(p.reason, lang)}</span></li>)}</ul>
        ) : <p className="ok-msg">{t("Ya tenemos todo lo que necesitábamos. ¡Gracias! Si quieres, puedes enviar algún documento más.", "We have everything we needed. Thank you! You can send more documents if you like.")}</p>}
        <FileUploader token={(await params).token} section="documentos" compact />
        {!!sent?.length && (
          <>
            <h2>{t("Enviado", "Sent")}</h2>
            <ul className="sb-sent">{sent.map((f, i) => <li key={i}>✓ {f.name}</li>)}</ul>
          </>
        )}
        <p className="sb-legal">{t(`Los documentos se guardan de forma privada y solo los ve ${a.name}, responsable del tratamiento de tus datos. Urbalens presta el servicio como encargado.`, `Documents are stored privately and only ${a.name}, the controller of your data, can see them. Urbalens provides the service as processor.`)} {t("Enlace válido hasta el", "Link valid until")} {new Date(c.link.expires_at).toLocaleDateString(locale(lang))}.</p>
      </main>
    </div>
  );
}

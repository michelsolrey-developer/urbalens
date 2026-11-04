import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { powerContext } from "@/lib/agency/representation";
import { lcFirst, REGISTRIES, registriesFor, SCOPES, type Registry } from "@/lib/agency/representation-core";
import { FileUploader } from "@/components/panel/AssetFiles";
import { PowerDeclare } from "@/components/PowerDeclare";
import { CopyField } from "@/components/panel/CopyField";
import { Suspense } from "react";
import { LangSwitch } from "@/components/LangSwitch";
import { getLang } from "@/i18n/server";
import { makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Authorise your agency" : "Autorizar a tu inmobiliaria", robots: { index: false } };
}

/** Instrucciones para que el propietario apodere a la agencia en el registro oficial. Sin cuenta. */
export default async function PowerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await powerContext(token);
  if (!c) notFound();
  const a = c.agency, p = c.power;
  const regs = registriesFor(p.scopes);
  const withDoc: Registry[] = p.scopes.includes("ibi") ? [...regs, "documento"] : regs;
  const lang = await getLang();
  const t = makeT(lang);
  const L = (x: string) => tr(x, lang);
  return (
    <div className="sb-page" style={{ "--brand": a.brand_color } as React.CSSProperties}>
      <header className="sb-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a.logo_url ? <img src={a.logo_url} alt={a.name} /> : <b>{a.name}</b>}
        <Suspense><LangSwitch /></Suspense>
      </header>
      <main className="sb-main">
        <div className="eyebrow">{t("Autorización de representación", "Authorisation of representation")}</div>
        <h1>{t(`Que ${a.name} pida los papeles por ti`, `Let ${a.name} request the paperwork for you`)}</h1>
        <p className="muted">{t(`Para ${c.asset.title || c.asset.address}, la inmobiliaria puede solicitar estos documentos en tu nombre, así no tienes que buscarlos tú:`, `For ${c.asset.title || c.asset.address}, the agency can request these documents on your behalf, so you don't have to track them down:`)}</p>
        <ul className="sb-list">{p.scopes.map((s) => <li key={s}><b>{L(SCOPES[s].label)}</b><span>{L(SCOPES[s].organism)}</span></li>)}</ul>

        <h2>{t("Datos del representante", "Representative details")}</h2>
        <div className="card pw-data">
          <div><span className="muted">{t("Razón social", "Legal name")}</span><CopyField value={a.legal_name ?? a.name} /></div>
          <div><span className="muted">{t("NIF", "Tax ID (NIF)")}</span><CopyField value={a.tax_id ?? "—"} /></div>
        </div>

        {regs.map((r, i) => (
          <section key={r} className="card pw-step">
            <div className="eyebrow">{t("Paso", "Step")} {i + 1}</div>
            <b>{L(REGISTRIES[r].label)}</b>
            <p className="muted" style={{ margin: 0 }}>{t("Sirve para:", "Valid for:")} {L(REGISTRIES[r].covers)}.</p>
            <p style={{ margin: 0 }}>{L(REGISTRIES[r].how)} {t("Como representante, indica la razón social y el NIF de arriba. Trámites:", "As the representative, enter the legal name and tax ID above. Procedures:")} {p.scopes.filter((s) => SCOPES[s].registry === r).map((s) => lang === "en" ? L(SCOPES[s].label) : lcFirst(SCOPES[s].label)).join(", ")}.</p>
            <div><a className="btn acc" href={REGISTRIES[r].url} target="_blank" rel="noreferrer">{t("Abrir", "Open")} {r === "represent" ? "Represent@" : t("el REA", "the REA")}</a></div>
          </section>
        ))}
        {p.scopes.includes("ibi") && <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t("Si no puedes usar Represent@ para el IBI: descarga la", "If you can't use Represent@ for the property tax: download the")} <a href={REGISTRIES.documento.url} target="_blank" rel="noreferrer">{t("autorización de representación del Institut Municipal d'Hisenda", "Municipal Tax Institute's authorisation of representation")}</a>, {t("fírmala y súbela aquí abajo.", "sign it and upload it below.")}</p>}

        <h2>{t("Justificante (opcional)", "Proof (optional)")}</h2>
        <p className="muted" style={{ margin: 0 }}>{t("Sube el justificante del apoderamiento o la autorización firmada para que la inmobiliaria lo compruebe antes.", "Upload the power of attorney receipt or the signed authorisation so the agency can check it sooner.")}</p>
        <FileUploader base={`/api/poder/${token}`} section="documentos" compact />

        <PowerDeclare token={token} registries={withDoc.map((r) => ({ id: r, label: r === "documento" ? t("He firmado la autorización del Institut Municipal d'Hisenda", "I have signed the Municipal Tax Institute authorisation") : t(`He dado de alta el apoderamiento en ${r === "represent" ? "Represent@" : "el REA"}`, `I have registered the power of attorney on ${r === "represent" ? "Represent@" : "the REA"}`) }))} done={!!p.declared_at} />

        <p className="sb-legal">{t(`Puedes revocar la autorización cuando quieras desde el mismo registro. ${a.name} es la responsable del tratamiento de tus datos; Urbalens presta el servicio como encargado y no guarda certificados digitales.`, `You can revoke the authorisation whenever you like on the same register. ${a.name} is the controller of your data; Urbalens provides the service as processor and does not store digital certificates.`)}</p>
      </main>
    </div>
  );
}

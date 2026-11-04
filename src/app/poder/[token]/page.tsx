import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { powerContext } from "@/lib/agency/representation";
import { lcFirst, REGISTRIES, registriesFor, SCOPES, type Registry } from "@/lib/agency/representation-core";
import { FileUploader } from "@/components/panel/AssetFiles";
import { PowerDeclare } from "@/components/PowerDeclare";
import { CopyField } from "@/components/panel/CopyField";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Autorizar a tu inmobiliaria", robots: { index: false } };

/** Instrucciones para que el propietario apodere a la agencia en el registro oficial. Sin cuenta. */
export default async function PowerPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const c = await powerContext(token);
  if (!c) notFound();
  const a = c.agency, p = c.power;
  const regs = registriesFor(p.scopes);
  const withDoc: Registry[] = p.scopes.includes("ibi") ? [...regs, "documento"] : regs;
  return (
    <div className="sb-page" style={{ "--brand": a.brand_color } as React.CSSProperties}>
      <header className="sb-head">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {a.logo_url ? <img src={a.logo_url} alt={a.name} /> : <b>{a.name}</b>}
      </header>
      <main className="sb-main">
        <div className="eyebrow">Autorización de representación</div>
        <h1>Que {a.name} pida los papeles por ti</h1>
        <p className="muted">Para {c.asset.title || c.asset.address}, la inmobiliaria puede solicitar estos documentos en tu nombre, así no tienes que buscarlos tú:</p>
        <ul className="sb-list">{p.scopes.map((s) => <li key={s}><b>{SCOPES[s].label}</b><span>{SCOPES[s].organism}</span></li>)}</ul>

        <h2>Datos del representante</h2>
        <div className="card pw-data">
          <div><span className="muted">Razón social</span><CopyField value={a.legal_name ?? a.name} /></div>
          <div><span className="muted">NIF</span><CopyField value={a.tax_id ?? "—"} /></div>
        </div>

        {regs.map((r, i) => (
          <section key={r} className="card pw-step">
            <div className="eyebrow">Paso {i + 1}</div>
            <b>{REGISTRIES[r].label}</b>
            <p className="muted" style={{ margin: 0 }}>Sirve para: {REGISTRIES[r].covers}.</p>
            <p style={{ margin: 0 }}>{REGISTRIES[r].how} Como representante, indica la razón social y el NIF de arriba. Trámites: {p.scopes.filter((s) => SCOPES[s].registry === r).map((s) => lcFirst(SCOPES[s].label)).join(", ")}.</p>
            <div><a className="btn acc" href={REGISTRIES[r].url} target="_blank" rel="noreferrer">Abrir {r === "represent" ? "Represent@" : "el REA"}</a></div>
          </section>
        ))}
        {p.scopes.includes("ibi") && <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Si no puedes usar Represent@ para el IBI: descarga la <a href={REGISTRIES.documento.url} target="_blank" rel="noreferrer">autorización de representación del Institut Municipal d&apos;Hisenda</a>, fírmala y súbela aquí abajo.</p>}

        <h2>Justificante (opcional)</h2>
        <p className="muted" style={{ margin: 0 }}>Sube el justificante del apoderamiento o la autorización firmada para que la inmobiliaria lo compruebe antes.</p>
        <FileUploader base={`/api/poder/${token}`} section="documentos" compact />

        <PowerDeclare token={token} registries={withDoc.map((r) => ({ id: r, label: r === "documento" ? "He firmado la autorización del Institut Municipal d'Hisenda" : `He dado de alta el apoderamiento en ${r === "represent" ? "Represent@" : "el REA"}` }))} done={!!p.declared_at} />

        <p className="sb-legal">Puedes revocar la autorización cuando quieras desde el mismo registro. {a.name} es la responsable del tratamiento de tus datos; Urbalens presta el servicio como encargado y no guarda certificados digitales.</p>
      </main>
    </div>
  );
}

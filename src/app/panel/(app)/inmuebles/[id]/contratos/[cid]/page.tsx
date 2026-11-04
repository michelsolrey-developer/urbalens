import type { Metadata } from "next";
import Link from "@/i18n/Link";
import { notFound } from "next/navigation";
import { getAssetForMember, requireMembership } from "@/lib/agency/service";
import { assetContacts, ROLE_LABEL } from "@/lib/agency/crm";
import { getContract } from "@/lib/contracts/service";
import { canGenerate, TEMPLATE_REVIEWED, validationChecklist, type DepositData, type RentalData } from "@/lib/contracts/model";
import { contractStatusAction } from "@/app/panel/contract-actions";
import { PanelShell } from "@/components/panel/PanelShell";
import { BodyEditor, DepositDataForm, GenerateButton, PrintButton, RentalDataForm, ValidateForm } from "@/components/panel/ContractForms";
import { getLang } from "@/i18n/server";
import { locale, makeT } from "@/i18n/core";
import { tr } from "@/i18n/dict";

export const dynamic = "force-dynamic";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getLang()) === "en" ? "Contract" : "Contrato", robots: { index: false } };
}

const STATUS: Record<string, [string, string, string]> = { borrador: ["warn", "Borrador", "Draft"], validado: ["ok", "Validado", "Validated"], firmado: ["ok", "Firmado", "Signed"], anulado: ["no", "Anulado", "Cancelled"] };

export default async function ContractPage({ params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  const m = await requireMembership(`/panel/inmuebles/${id}/contratos/${cid}`);
  const lang = await getLang();
  const t = makeT(lang);
  const [a, c] = await Promise.all([getAssetForMember(m, id), getContract(m, cid)]);
  if (!a || !c || c.asset_id !== id) notFound();
  const people = (await assetContacts(m.agency.id, id)).map((l) => ({ id: l.contact.id, name: l.contact.full_name, role: tr(ROLE_LABEL[l.role], lang).toLowerCase() }));
  const uniq = [...new Map(people.map((p) => [`${p.id}`, p])).values()];
  const locked = c.status !== "borrador";
  const checks = c.checks ?? [];
  const ok = canGenerate(checks);
  const [cls, les, len] = STATUS[c.status];
  const label = t(les, len);
  const title = c.kind === "alquiler" ? t("Contrato de alquiler de vivienda", "Residential lease") : t("Contrato de arras", "Deposit contract");
  return (
    <PanelShell m={m} current="" title={title} sub={a.title || a.address || ""} actions={<span className={`chip ${cls}`}><i />{label}</span>}>
      <p className="no-print" style={{ margin: "0 0 12px" }}><Link href={`/panel/inmuebles/${id}`}>{t("← Expediente", "← Property file")}</Link></p>
      {!TEMPLATE_REVIEWED && <div className="card ct-banner no-print" role="status">{t("Plantilla", "Template")} <b>{c.template_version}</b> {t("pendiente de revisión por un abogado. El agente redacta y comprueba, pero el contrato debe revisarlo un profesional antes de firmarse. Urbalens no presta asesoramiento jurídico.", "pending review by a lawyer. The agent drafts and checks, but a professional must review the contract before signing. Urbalens does not provide legal advice. The contract text is in Spanish.")}</div>}

      <div className="ct-steps">
        <section className="stack no-print">
          <h2 className="ct-h"><span>1</span>{t("Datos del contrato", "Contract details")}</h2>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>{t("Rellenado con lo que ya sabe el expediente. Las partes salen de «Contactos del inmueble»; sus documentos y domicilios, de su ficha de contacto.", "Filled in with what the file already knows. The parties come from «Property contacts»; their IDs and addresses, from their contact record.")}</p>
          {c.kind === "alquiler" ? <RentalDataForm id={c.id} d={c.data as RentalData} people={uniq} locked={locked} /> : <DepositDataForm id={c.id} d={c.data as DepositData} people={uniq} locked={locked} />}
        </section>

        <section className="stack no-print">
          <h2 className="ct-h"><span>2</span>{t("Comprobaciones", "Checks")}</h2>
          {checks.length ? <ul className="issues">{checks.map((x) => <li key={x.code + x.text}><span className={`dot ${x.level}`} /><span>{x.text}</span></li>)}</ul>
            : <p className="muted" style={{ margin: 0 }}>{t("Guarda los datos para comprobarlos.", "Save the details to check them.")}</p>}
          {!locked && <GenerateButton id={c.id} disabled={!checks.length || !ok} again={!!c.body} />}
        </section>

        {c.body && (
          <section className="stack">
            <h2 className="ct-h no-print"><span>3</span>{t("Texto del contrato", "Contract text")}</h2>
            {c.notes_for_agent && <div className="card ct-notes no-print"><b>{t("El agente pide revisar:", "The agent asks you to review:")}</b><ul>{c.notes_for_agent.split("\n").filter(Boolean).map((n) => <li key={n}>{n}</li>)}</ul></div>}
            <div className="no-print" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><PrintButton /></div>
            <BodyEditor id={c.id} body={c.body} locked={locked} />
          </section>
        )}

        {c.body && (
          <section className="stack no-print">
            <h2 className="ct-h"><span>4</span>{t("Revisión y validación", "Review and validation")}</h2>
            {c.status === "borrador" ? <ValidateForm id={c.id} items={validationChecklist(c.kind)} /> : (
              <div className="card" style={{ padding: 16 }}>
                <p style={{ margin: "0 0 10px" }}>{t("Validado el", "Validated on")} {c.validated_at ? new Date(c.validated_at).toLocaleString(locale(lang)) : "—"} {t("por", "by")} {String((c.checklist as Record<string, unknown>)._por ?? t("la agencia", "the agency"))} · {t("plantilla", "template")} {c.template_version}.</p>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {c.status === "validado" && <form action={contractStatusAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="firmado" /><button className="btn acc" type="submit">{t("Marcar como firmado", "Mark as signed")}</button></form>}
                  <form action={contractStatusAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="borrador" /><button className="btn ghost" type="submit">{t("Volver a borrador", "Back to draft")}</button></form>
                  {c.status !== "anulado" && <form action={contractStatusAction}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="anulado" /><button className="btn ghost" type="submit">{t("Anular", "Cancel contract")}</button></form>}
                </div>
              </div>
            )}
          </section>
        )}
      </div>
    </PanelShell>
  );
}

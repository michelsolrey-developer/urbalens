import Link from "@/i18n/Link";
import { makeT, locale, type Lang } from "@/i18n/core";
import { ProposalForm } from "./CaptacionForms";
import { ProposalFactsView } from "@/components/ProposalFactsView";
import { revokeProposalAction } from "@/app/panel/captacion-actions";
import { RESPONSE_LABEL, type ProposalFacts } from "@/lib/agency/captacion-core";
import type { ProposalRow } from "@/lib/agency/captacion";

/** Pestaña «Propuesta al propietario»: vista previa de los datos oficiales, el formulario y las propuestas enviadas. */
export function OwnerProposal({ lang, assetId, stage, ctx, rows, site, canWrite }: {
  lang: Lang; assetId: string; stage: string; site: string; canWrite: boolean; rows: ProposalRow[];
  ctx: { facts: ProposalFacts; hasReport: boolean; owner: { full_name: string; email: string | null } | null; plan: string[]; fee: string | null; operation: string };
}) {
  const t = makeT(lang);
  const loc = locale(lang);
  const d = (iso: string) => new Date(iso).toLocaleDateString(loc, { day: "numeric", month: "short" });
  return (
    <div className="stack" style={{ gap: 16 }}>
      <section className="card" style={{ padding: 20 }}>
        <div className="eyebrow">{stage === "captacion" ? t("En captación · aún sin encargo", "In acquisition · no mandate yet") : t("Propietario", "Owner")}</div>
        <h2 className="h3" style={{ margin: "4px 0 6px" }}>{t("Propuesta al propietario", "Proposal to the owner")}</h2>
        <p className="muted t-14" style={{ marginTop: 0 }}>{t("Un enlace con tu marca: los datos oficiales del inmueble con su fuente, los papeles, tu precio, cómo trabajaréis y tus honorarios. El propietario puede pedir que le llaméis o encargaros la operación desde el mismo enlace.", "A branded link: the property's official data with sources, the papers, your price, how you'll work and your fees. The owner can ask for a call or give you the mandate from the same link.")}</p>
        {!ctx.owner && <p className="t-14">{t("Aún no hay propietario vinculado.", "No owner linked yet.")} <Link href={`/panel/inmuebles/${assetId}#contactos`}>{t("Vincúlalo en el expediente", "Link one in the file")}</Link> {t("o da de alta uno en", "or add one in")} <Link href="/panel/captacion?nuevo=1#alta">{t("Captación", "Acquisition")}</Link>.</p>}
        {canWrite ? <ProposalForm assetId={assetId} plan={ctx.plan} fee={ctx.fee} rental={ctx.operation !== "venta"} /> : <p className="muted t-14">{t("Tu rol permite verla, no crearla.", "Your role can view it, not create it.")}</p>}
      </section>

      {rows.length > 0 && (
        <section className="card" style={{ padding: 20 }}>
          <h2 className="h3" style={{ marginTop: 0 }}>{t("Propuestas enviadas", "Proposals sent")}</h2>
          <ul className="doclist">{rows.map((r) => {
            const dead = !!r.revoked_at || new Date(r.expires_at) < new Date();
            return (
              <li key={r.id}>
                <div><b>{d(r.created_at)}</b>{r.price_suggested ? ` · ${Math.round(Number(r.price_suggested)).toLocaleString("es-ES")} €` : ""} · {r.views ? t(`vista ${r.views} ${r.views === 1 ? "vez" : "veces"}${r.viewed_at ? `, la última el ${d(r.viewed_at)}` : ""}`, `viewed ${r.views}×`) : t("sin abrir", "not opened")}
                  {r.response && <> · <b style={{ color: "var(--ok)" }}>{RESPONSE_LABEL[r.response.kind]}</b>{r.response.phone ? ` (${r.response.phone})` : ""}{r.response.comment ? ` «${r.response.comment}»` : ""}</>}
                  {dead && <span className="muted"> · {r.revoked_at ? t("anulada", "revoked") : t("caducada", "expired")}</span>}</div>
                <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
                  <a href={`${site}/propuesta/${r.token}`} target="_blank" rel="noreferrer" className="t-13">{t("Ver como el propietario", "View as the owner")}</a>
                  {!dead && canWrite && <form action={revokeProposalAction}><input type="hidden" name="asset_id" value={assetId} /><input type="hidden" name="id" value={r.id} /><button className="btn ghost sm" type="submit">{t("Anular", "Revoke")}</button></form>}
                </span>
              </li>
            );
          })}</ul>
        </section>
      )}

      <section className="card" style={{ padding: 20 }}>
        <h2 className="h3" style={{ marginTop: 0 }}>{t("Lo que verá el propietario", "What the owner will see")}</h2>
        <ProposalFactsView f={ctx.facts} />
      </section>
    </div>
  );
}

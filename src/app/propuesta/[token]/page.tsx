import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { publicProposal } from "@/lib/agency/captacion";
import { OP_WORD, RESPONSE_LABEL } from "@/lib/agency/captacion-core";
import { ProposalFactsView } from "@/components/ProposalFactsView";
import { Reply } from "./Reply";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Propuesta para tu inmueble", robots: { index: false } };

const eur = (n: number) => `${Math.round(n).toLocaleString("es-ES")} €`;
const day = (iso: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

/**
 * Propuesta de captación: lo que la agencia sabe del inmueble por fuentes oficiales, los papeles, cómo trabajaría,
 * sus honorarios y la respuesta del propietario. Información con fuente, no asesoramiento jurídico.
 */
export default async function ProposalPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const p = await publicProposal(token);
  if (!p) notFound();
  const rental = p.operation !== "venta";
  const first = p.owner?.trim().split(/\s+/)[0];
  return (
    <main className="vb ow">
      <header className="vb-head" style={{ borderColor: p.agency.brand_color ?? undefined }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.agency.logo_url ? <img src={p.agency.logo_url} alt={p.agency.name} /> : <b>{p.agency.name}</b>}
      </header>
      <section className="vb-card stack" style={{ gap: 22 }}>
        <div>
          <h1>Propuesta para {OP_WORD[p.operation]} de {p.facts.address}</h1>
          <p className="vb-sub">{first ? `Hola, ${first}. ` : ""}Esto es lo que dicen los datos oficiales de tu inmueble y cómo trabajaríamos contigo. Preparada el {day(p.createdAt)}.</p>
          {p.note && <p className="ow-note">{p.note}</p>}
        </div>

        {p.price && (
          <div className="cap-price">
            <span className="muted t-13">{rental ? "Renta que te proponemos" : "Precio que te proponemos"}</span>
            <b>{eur(p.price)}{rental ? " al mes" : ""}</b>
            {p.priceNote && <p>{p.priceNote}</p>}
            <small className="muted">Es nuestra recomendación como profesionales. La decisión es tuya.</small>
          </div>
        )}

        <ProposalFactsView f={p.facts} />

        {p.plan.length > 0 && (
          <div className="stack" style={{ gap: 8 }}>
            <b>Cómo trabajaremos</b>
            <ol className="cap-plan">{p.plan.map((x, i) => <li key={i}>{x}</li>)}</ol>
          </div>
        )}
        {p.fee && <div className="stack" style={{ gap: 4 }}><b>Honorarios</b><p style={{ margin: 0 }}>{p.fee}</p></div>}

        {p.response ? (
          <div className="vb-done" role="status"><b>Ya nos diste tu respuesta</b><p>{RESPONSE_LABEL[p.response.kind]}{p.response.comment ? `: «${p.response.comment}»` : "."} Si quieres cambiarla, llámanos{p.agency.contact_phone ? ` al ${p.agency.contact_phone}` : ""}.</p></div>
        ) : p.expired ? (
          <p className="error">Esta propuesta ha caducado. Pide una actualizada a {p.agency.name}{p.agency.contact_phone ? ` (${p.agency.contact_phone})` : ""}.</p>
        ) : (
          <Reply token={token} phone={null} word={OP_WORD[p.operation]} />
        )}
        {(p.agency.contact_phone || p.agency.contact_email) && <p className="t-14" style={{ margin: 0 }}>{p.agency.name}{p.agency.contact_phone ? <> · <a href={`tel:${p.agency.contact_phone.replace(/\s/g, "")}`}>{p.agency.contact_phone}</a></> : null}{p.agency.contact_email ? <> · <a href={`mailto:${p.agency.contact_email}`}>{p.agency.contact_email}</a></> : null}</p>}
      </section>
      <p className="vb-foot">Preparada con Urbalens para {p.agency.name}{p.agency.legal_name ? ` (${p.agency.legal_name})` : ""}. Los datos proceden de fuentes oficiales, indicadas en cada uno, a la fecha de la propuesta. Es información, no una tasación ni asesoramiento jurídico.</p>
    </main>
  );
}
